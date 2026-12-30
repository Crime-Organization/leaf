# Arquitetura do Leaf

Este documento registra o que já existe no SEMPER, o que o Leaf reaproveita e por quê. Foi escrito depois de ler o código do repositório [Crime-Organization/semper](https://github.com/Crime-Organization/semper) (commit de 25/11/2026). O que não pude confirmar no código está marcado com **(a confirmar)**.

---

## 1. O que o SEMPER já tem

O módulo **Documentos** do SEMPER não é um projeto do futuro: está no `main` e é maduro.

| Peça | Onde | O que faz |
|---|---|---|
| Página | `app/src/paginas/Documentos.tsx` | Explorador de pastas, tabela, busca, filtros, arquivadas, arrastar anotação para pasta |
| Cartão da anotação | `app/src/paginas/CartaoAnotacao.tsx` | Abre a anotação em janela, com barra de formatação e "salvo no pé" |
| Editor ao vivo (contrato) | `app/src/ui/base/EditorAoVivo.tsx` | Carrega o miolo só quando um editor aparece na tela |
| Editor ao vivo (miolo) | `app/src/ui/base/EditorAoVivoCodeMirror.tsx` | CodeMirror 6: esconde a marcação, bolinha de lista, caixinha de tarefa clicável, divisória, formatação atômica |
| Regras do editor | `app/src/regras/aoVivo.ts` (34 KB) | Puras e testadas: o que esconder, o que destacar em cada linha |
| Regras de formatação | `app/src/regras/formatacao.ts` (45 KB) | Puras e testadas: negrito, itálico, listas, Ctrl+B, Ctrl+I |
| Leitura formatada | `app/src/ui/base/TextoFormatado.tsx` | O mesmo conteúdo sem edição — é o "modo leitura" |
| Pastas e etiquetas | `app/src/ui/Pastas.tsx`, migração `20261118120000` | Árvore de pastas por escritório, etiquetas |
| Exportar `.md` | `app/src/regras/anotacaoEmMarkdown.ts` | Frontmatter YAML compatível com Obsidian |

**Stack:** React 19, TypeScript, Vite 8, CodeMirror 6 (`@codemirror/state` 6.7.6, `view` 6.43.15, `commands` 6.11.1), Supabase. Testes com Vitest e Playwright, lint com oxlint. Sem Tailwind: CSS com variáveis em `app/src/estilo.css`.

**Convenções que o Leaf segue também:** nomes em português; teste Dado/Quando/Então; sem número mágico (constantes nomeadas); escolha por tipo ou estado vira tabela, não cadeia de `if`; só uma camada fala com o banco.

---

## 2. Modelo de dados atual

Da migração `supabase/migrations/20261117143714_anotacoes.sql`:

```
public.anotacoes
  id             uuid, chave
  escritorio_id  uuid  → multi-escritório, com RLS
  codigo         text  → curto e aleatório, gerado por gatilho; estável
  titulo         text  → até 300 caracteres
  texto          text  → Markdown puro, até 200.000 caracteres (desde a migração 20261119020000)
  responsavel_id uuid
  participantes  uuid[] (até 20)
  ligada_a       text[] → módulos dos itens ligados
  arquivado_em / arquivado_por
  criado_por / criado_em / atualizado_por / atualizado_em
  busca          text gerada (sem acento) para busca por pedaço de palavra
```

Mais `public.anotacao_historico` (o que mudou, campo a campo), `public.pastas` e as etiquetas da migração `20261118120000`. Ligação com pessoas, processos, contratos, demandas, tarefas e compromissos em tabela própria.

### O formato de arquivo já existe

`anotacaoEmMarkdown.ts` grava a anotação como `.md` com frontmatter YAML:

```markdown
---
codigo: A7K2QX
criada: 2026-11-17T14:05:00Z
atualizada: 2026-11-18T09:31:00Z
responsavel: Fulano de Tal
pasta: Escritório / POPs / Financeiro
etiquetas:
  - processo
ligada_a:
  - Processo · 0001234-56 · Apelação
---

# Título

Texto exatamente como foi escrito.
```

**Isso resolve o formato do Leaf de graça:** o arquivo local do Leaf é o mesmo arquivo que o SEMPER exporta, e o campo `codigo` é o identificador que permite casar arquivo e anotação na hora de sincronizar.

---

## 3. Decisões

### D1. Stack igual à do SEMPER

React 19 + TypeScript + Vite. Não é preferência de gosto: é o que permite **reaproveitar as regras do editor**, que são TypeScript puro e já têm teste. Uma casca em JavaScript puro obrigaria a reescrever 79 KB de regras testadas — e o comportamento das duas telas começaria a divergir na primeira correção.

### D2. Editor é o do SEMPER, com as versões travadas

As regras de `aoVivo.ts` e `formatacao.ts` são copiadas para `src/editor/regras/`, cada arquivo com um cabeçalho dizendo de onde veio e de qual commit. As versões do CodeMirror ficam **travadas nas mesmas do SEMPER**, porque as regras dependem do comportamento de decoração daquela versão.

Quando o código estabilizar, os dois repositórios passam a consumir um pacote comum (npm privado ou submódulo) em vez de cópia.

### D3. Casca: Tauri

| | Tauri | Electron | PWA |
|---|---|---|---|
| Instalador | ~10 MB | ~150 MB | 0 |
| Abrir | ~0,3–0,8 s | ~1,5–3 s | ~1–2 s |
| RAM | ~80–150 MB | ~200–350 MB | herda o navegador |
| Pasta local | nativa | nativa | pede permissão por sessão |
| Sync com o app fechado | sim | sim | não |

O WebView2 já está instalado no Windows 11, então o Tauri usa o mesmo motor do Edge que já está na máquina — sem baixar um navegador inteiro.

**Rust não é reescrita.** A interface continua React; o Rust é só a casca (janela, ícone, arquivos, bandeja do sistema, iniciar com o Windows). Reescrever o editor em Rust não traria ganho: o custo está na interface, não no processamento.

O PWA fica como **caminho de desenvolvimento** (abrir no navegador durante o trabalho), não como produto final: acesso a pasta e sincronização em segundo plano são justamente os dois requisitos que ele não atende bem.

### D4. Sincronização fala com o Supabase, não com uma API nova

O Supabase *já é* a API: PostgREST com as tabelas e as regras de RLS por `escritorio_id`. Criar uma API intermediária só para o Leaf duplicaria as regras de acesso — e regra duplicada é regra que vai divergir.

### D5. Conflito: uma coluna `versao` na anotação

> **Revista na D36** (30/12/2026): o SEMPER já confere o `atualizado_em` ao gravar o texto, e a primeira versão usa isso, sem mudança no banco.

Hoje o banco carimba `atualizado_em` e `atualizado_por`, o que serve para exibir, mas não para detectar edição concorrente com segurança (dois relógios diferentes, duas gravações no mesmo segundo).

Proposta: uma migração **que só acrescenta** em `anotacoes`:

```sql
alter table public.anotacoes add column versao bigint not null default 0;
```

O gatilho `carimbo` passa a incrementar `versao`. O Leaf manda sempre `update … where id = ? and versao = <a que ele leu>`; se nenhuma linha voltar, houve edição concorrente, e a pessoa escolhe: **manter o meu**, **manter o do servidor**, ou **ver a diferença**.

Isso é uma mudança no SEMPER e **não sai do Leaf direto para lá**. O caminho é: preparar num **branch** do repositório do SEMPER, apresentar o que mudou para o dono revisar, e só depois juntar ao `main`. Na hora de juntar, valem as regras do SEMPER: tarefa no quadro antes, migração só acrescentando, versão anterior do site continuando a funcionar. Ver [AGENTS.md](../AGENTS.md).

### D6. Espelho local cifrado, e só do que foi aberto

> **Substituída pela D36** (30/12/2026): baixa tudo o que a pessoa vê no SEMPER, numa pasta escolhida por ela, com PIN para abrir sem internet.

`anotacoes.texto` guarda dados de clientes. Um espelho completo no disco colocaria dados pessoais fora do Supabase, o que pesa sob a LGPD.

Decisão: guardar localmente **apenas as anotações que a pessoa abriu**, cifradas (AES-GCM com a chave guardada pelo Windows, via cofre do Tauri), e apagar tudo ao sair da conta. O modo "pasta local" (arquivos `.md` soltos, sem login) não passa por isso — ali o arquivo é do usuário, no disco dele.

### D7. Pasta local e SEMPER são o mesmo formato

O arquivo `.md` do Leaf tem o mesmo frontmatter do export do SEMPER (`anotacaoEmMarkdown.ts`): `codigo`, `criada`, `atualizada`, `responsavel`, `pasta`, `etiquetas`, `ligada_a`. Nada de formato próprio. Assim:

- o que o Leaf grava pode ser importado no SEMPER;
- o que o SEMPER exporta pode ser aberto no Leaf;
- e, no futuro, "pasta local" e "anotações do SEMPER" podem ser a mesma árvore de arquivos, com a pasta sendo a fonte da verdade.

### D8. Identidade visual: a do SEMPER, não uma invenção

Decisão do dono: **manter as opções do SEMPER**. O Leaf usa as mesmas variáveis e as mesmas regras de estilo dele:

- as variáveis de `app/src/estilo.css` (`--accent: #377D22`, `--ink`, `--text`, `--muted`, `--line`, `--soft`, `--bg`…), com o mesmo bloco de tema escuro (`prefers-color-scheme` e `data-tema`);
- a fonte **Lato**, servida pelo próprio aplicativo (`@fontsource/lato`, como no SEMPER — nada é buscado no Google, e funciona offline);
- o bloco `.editor-ao-vivo` e as classes `.ao-vivo-*` copiados sem mudança, com as mesmas medidas: `--texto-nota` (16px), `--passo-da-nota` (1.65), `--texto-nota-titulo-1/2/3`, `--recuo-da-lista`, `--tamanho-da-caixinha`, `--texto-tabela`.

O Leaf acrescenta só a **casca** que o SEMPER não tem (barra do topo com a marca, pé com a contagem e o selo) e a coluna de leitura centralizada — porque lá a anotação abre dentro de uma janela, não numa janela própria.

### D9. A margem à esquerda: onde os sinais aparecem

> **Trocada pela D21** (24/12/2026): a margem saiu, e os sinais aparecem no próprio texto com dois cliques. Fica aqui como história.

Pedido do dono (28/11): existe uma margem à esquerda por todo o texto, onde ele está alinhado. Levando o cursor para a beirada esquerda de uma linha, **o sinal daquela linha aparece na margem, sem mover o texto**, e nessa posição o Backspace e o que se digita mexem na formatação. Sem botão e sem comando.

Como ficou:

- o texto é desenhado numa coluna, com uma faixa de `--largura-da-margem` reservada à esquerda (`padding-left` do `.cm-content`);
- quando o cursor está **antes do fim do sinal** de uma linha (`inicio <= cursor < inicio + prefixo`) e não há nada escolhido, as marcações daquele prefixo (`esconder`, `marcador`, `caixinha`) viram `Decoration.mark` com a classe `.ao-vivo-na-margem`, em vez de `Decoration.replace`;
- essa classe desenha o sinal com `width: var(--largura-da-margem); margin-left: calc(-1 * var(--largura-da-margem))`: a caixa ocupa a faixa e recua o mesmo tanto, então **o texto não sai do lugar**;
- como o sinal volta a ser texto, o cursor entra nele e edita: o `keymap` intercepta o Backspace na beirada da linha para **tirar um sinal** (`"## "` vira `"# "`) em vez de juntar a linha com a de cima. Digitar na beirada insere antes do sinal, o que é como se cria a formatação (digitar `#` numa linha de texto a transforma em título).

Diferenças em relação ao SEMPER, registradas de propósito:

| | SEMPER | Leaf |
|---|---|---|
| sinal do título, lista, citação, tarefa | sempre escondido | escondido, aparece na margem quando o cursor está na beirada |
| sinais do meio da linha (`**`, `` ` ``, `~~`) | escondidos | escondidos (a margem é só do começo da linha) |
| Backspace na beirada da linha | junta com a linha de cima | tira o primeiro sinal |

A regra compartilhada continua intacta: `regras/aoVivo.ts` diz o que é sinal, o que é destaque e o que é desenho; quem escolhe entre esconder e mostrar na margem é só a tela do Leaf.

### D10. A diagramação: a mesma da janela da anotação do SEMPER

Decisão do dono (28/11), a partir de uma captura da tela do SEMPER: o Leaf segue a mesma ordem.

```
marca do aplicativo

Título grande, editável no próprio lugar

B I H • 1. ☑ ❝ </> 🔗        ← só em tela de toque (ver D20)

texto
```

Como no SEMPER (`app/src/estilo.css`, o bloco `.editor-de-texto`):

- **quem rola é a área, não o editor** (`.cm-scroller { overflow: visible }`), então o título acompanha o texto;
- os botões da barra **não têm moldura**: são ícones apagados (opacidade 0,55) que ficam nítidos com o mouse ou o foco;
- o título é um campo sem moldura, grande (2,3 rem, peso 900), editável no lugar.

O que **não** veio da janela da anotação do SEMPER, por ora: responsável, participantes, etiquetas, itens ligados, histórico, comentários e a linha "Anotação 37EE5B22 · criada em…". O pé do Leaf mostra a contagem de palavras.

### D11. O rumo do programa

Decisões do dono (23/12/2026):

- **Rust com Tauri** (confirma a D3), mantendo a área de escrever (CodeMirror) igual à do SEMPER. O editor deve virar uma **peça comum** aos dois; os programas seguem separados e trocam só os textos `.md`.
- **Download gratuito para qualquer pessoa**, rodando localmente e abrindo os `.md` do próprio aparelho, em **computador e celular**. A entrada com a conta do SEMPER vem no futuro.
- **Só texto, tabelas e formatação.** Sem quadro branco, bancos de dados ou opções de imagem por enquanto.
- **Ordem do que entra no editor:** (1) menu "/", barra ao selecionar, edição de tabela, localizar e substituir; (2) marca-texto, riscado, mais níveis de título, caixas de destaque, notas de rodapé; (3) sumário, recolher seções, arrastar parágrafos; (4) ligações `[[` e quem aponta para o documento.
- **Não copiar nem adaptar código do Flowplan**, que é AGPL-3.0.

- **Android e iPhone**, os dois. (Adiado em 24/12/2026: ver D17.)
- **Sinais no celular:** "escondidos até eu clicar em cima do texto e eles aparecerem" (ver D13).

### D12. As teclas seguem o SEMPER, menos com os sinais à vista

O Enter, o Backspace, o Delete e o que se digita usam as regras de `regras/aoVivo.ts`, como no SEMPER. Com os sinais **à vista** por dois cliques (D21), apagar e escrever não passam por elas: ali o sinal é texto comum. Com os sinais escondidos, o cursor não para antes do começo escondido da linha, como no SEMPER.

Duas diferenças em relação à tela do SEMPER, a propor lá (as regras compartilhadas não mudaram):

- com o cursor no fim de um negrito, antes do `**` escondido que fecha, o Enter vem depois do sinal, para ele não descer sozinho;
- apertar o B, o I ou o Código de novo, antes de digitar, desiste da marca.

Limite conhecido, igual ao do SEMPER: a palavra que o teclado do celular vai **compondo** não passa por essas regras, então o B sem nada escolhido pode não valer ali.

### D13. No celular, os sinais aparecem ao tocar

Os sinais ficam escondidos; o toque numa linha mostra **todos os sinais daquela linha** (os do começo e os do meio, como `**`), no próprio lugar. Ao tocar em outra linha, ou sair do texto, eles somem. "Da linha tocada" é a leitura feita da resposta do dono; se ele corrigir, vale a correção.

- Vale para quem usa o dedo (`pointer: coarse`), e não para janela estreita: tablet entra, computador não.
- Mesmo à vista, os sinais seguem protegidos pelas regras da D12: apagar tira a letra, não o sinal. Para tirar a formatação, usa-se o botão ou o Backspace no começo da linha.
- O editor não pega o foco ao abrir, para não mostrar sinais nem abrir o teclado antes do toque.

### D14. Menu "/", barra do trecho, tabela e localizar

O grupo 1 da D11. O que é só do Leaf fica em arquivos próprios (`regras/tabela.ts`, `regras/menuDeInserir.ts`, `editor/tabelaAoVivo.ts`, `editor/menuDoTexto.ts`, `editor/busca.ts`), para `aoVivo.ts` e `formatacao.ts` continuarem iguais aos do SEMPER.

- **Peças oficiais** do CodeMirror para o menu (`@codemirror/autocomplete`) e para localizar (`@codemirror/search`), em versão exata. Elas não mudam as versões travadas de `state`, `view` e `commands`.
- **Menu "/"** abre no começo da linha ou depois de um espaço; não abre em código nem em tabela.
- **Barra do trecho** só no computador: no celular, o menu do próprio aparelho (copiar, colar) abre no mesmo lugar, e a barra de cima está sempre à mão.
- **Localizar** só acha o que se vê. Sem isso, "substituir tudo" num traço desmancharia listas e tabelas.
- **Tabela** é desenhada e editada no lugar; o texto continua Markdown. Mudar uma célula reescreve a tabela com espaços padronizados. A tabela fica em texto enquanto se escreve uma à mão e enquanto a busca tem um trecho escolhido nela.
- O que se digita colado à tabela vai para um parágrafo próprio, e a barra não age sobre uma escolha que encosta nela: um sinal ali desmancharia o Markdown escondido.

Limites conhecidos: numa célula só valem as marcas: negrito, itálico, código, riscado e marca-texto (o link se escreve com os sinais). O alinhamento e o arrasto vieram depois: D33.

### D15. Abrir, salvar e as abas

- **Um arquivo por vez**, aberto pelo seletor do aparelho. Abrir a pasta inteira saiu do plano (D22).
- **O formato é o da D7.** Abrir e salvar sem mexer devolve o arquivo igual: propriedades, quebras de linha do Windows e tudo o mais. Sem "# " na primeira linha, o título mostrado é o nome do arquivo, e ele só é escrito se a pessoa o mudar.
- **Onde o navegador deixa** (Chrome e Edge no computador), o Leaf grava no próprio arquivo. **Onde não deixa** (Firefox, Safari, iPhone), salvar baixa uma cópia. O aplicativo da D3 acaba com essa diferença.
- **Salvar como** (F12, ou pelo menu; dono, 24/12/2026) pergunta onde gravar e passa a trabalhar no arquivo novo; o de antes fica como estava. Onde o navegador não deixa escolher, uma janela explica que a cópia vai para a pasta de downloads, antes de baixá-la. O F12 abre as ferramentas de desenvolvedor no Chrome e no Edge, mas não é tecla reservada: a página recebe primeiro e segura (conferido no código do Chromium, `accelerator_table.cc`). Elas continuam no Ctrl+Shift+I.
- **Contra perda:** pergunta antes de fechar uma aba ou a página com mudanças; se outro programa mexeu no arquivo, pergunta antes de gravar por cima; recusa arquivo que não é texto. Os textos antigos, que não são UTF-8, também abrem (D35).
- **Uma aba por documento aberto** (pedido do dono, 23/12/2026), na mesma linha do ícone e do nome do Leaf, com um ponto nas que têm mudanças por salvar. Cada aba guarda o cursor, a rolagem e o que dá para desfazer. O mesmo arquivo não abre em duas.
- Limite: no navegador, ao recarregar ou fechar o Leaf, as abas não voltam sozinhas. No instalado, voltam (D29).

### D16. As pastas do SEMPER dentro do Leaf

Pedido do dono (23/12/2026): navegar no Leaf pelos documentos sincronizados com o SEMPER, nas **pastas do SEMPER na nuvem**, e abrir dali cada um numa aba. Depende da entrada com a conta e da sincronização (D4 a D6), que vêm antes. As regras da árvore já existem no SEMPER (`regras/pastas.ts`, seção 7).

As pastas ficam numa **barra lateral em árvore, como a do Obsidian**: pastas que abrem e fecham, documentos dentro delas e o que está à vista realçado. Ela **só aparece com o SEMPER conectado** (dono, 24/12/2026); sem conta, o Leaf não mostra barra lateral nenhuma.

### D17. O aplicativo de celular fica adiado

Decisão do dono (24/12/2026): "A gente não vai fazer aplicativo de celular por agora. Por agora é só o do computador e o que vai pro navegador."

É adiamento, não desistência: as decisões da D11 e da D13 continuam valendo para quando ele entrar, e o que já funciona em tela pequena, pelo navegador, fica.

### D18. Marca-texto, títulos 4 a 6, caixas e notas de rodapé

O grupo 2 da D11. O riscado já era lido; ganhou botão e atalho.

- **No arquivo**, tudo é Markdown que outros programas conhecem: `==marca-texto==`, `####` a `######`, `> [!NOTE]` (GitHub e Obsidian) e `[^1]` com `[^1]: ` no fim. Abrir e salvar continua devolvendo o arquivo igual.
- **As regras do SEMPER não mudaram.** `regras/leituraDoLeaf.ts` completa o que elas leem, e `regras/escritaNoLeaf.ts` faz as teclas passarem por elas com um texto do mesmo tamanho que elas entendem (`==` como `~~`, `#### ` como um número de lista). Assim apagar, escrever e continuar a lista seguem iguais ao resto.
- **No SEMPER**, enquanto ele não tiver isso, os quatro aparecem com os sinais à mostra (a caixa, como citação). Nada se perde. Levar para lá é proposta à parte, pelo caminho do [AGENTS.md](../AGENTS.md).
- **Caixas:** cinco tipos no menu. Os outros nomes do Obsidian são lidos, com a cor mais próxima; o "+" e o "-" (recolher) ficam no arquivo, mas a caixa não recolhe ainda (grupo 3).
- **Notas:** o número novo é o seguinte ao maior já usado, e as notas não são renumeradas quando uma sai ou muda de lugar. Apagar o número no texto não apaga a nota do fim.
- Numa célula de tabela valem o marca-texto e o riscado; a nota de rodapé, não.

### D19. A largura do texto é escolhida

Pedido do dono (24/12/2026): o texto estava mais estreito que no Obsidian, e a largura devia poder ser escolhida.

- **Quatro larguras:** estreita (580 px), normal (700 px, a do Obsidian), larga (920 px) e janela inteira. As medidas ficam em `estilo.css`, contadas só no texto.
- A escolha vale para todas as abas e fica guardada no aparelho (`arquivos/preferencias.ts`), nunca no arquivo `.md`.
- Na tela estreita o botão some: o texto já ocupa a largura toda.

### D20. O alto da tela: abas, "+" e menu

Pedido do dono (24/12/2026), com o Chrome e o Obsidian como referência.

- **Abas** do tamanho do nome (de 108 a 220 px), que encolhem juntas e depois rolam, com um risco entre as que não estão à vista e o **+** logo depois da última. A ativa se emenda no documento. A largura fixa de 210 px, da primeira versão, deixava um vão entre o nome e o X, e o dono a achou desproporcional.
- **Endereço** do documento logo abaixo das abas, como no Obsidian (`Pasta / Pasta / nome`). O navegador só conta ao Leaf o **nome** de um arquivo solto, nunca a pasta, e o Leaf não inventa: mostra "Pasta não informada". Por enquanto fica assim: abrir uma pasta inteira para mostrar o caminho foi recusado (D22), e o caminho completo só seria possível no programa instalado da D3.
- **Menu** dos três tracinhos, à direita: abrir, salvar, salvar como, localizar e substituir, a largura do texto (D19), o tema e o manual, que é um `.md` (`app/src/ui/manual.md`) aberto numa aba como outro qualquer. Um teste confere que ele traz todos os atalhos. Documento novo é o "+".
- **A barra fixa saiu do computador** (dono, 24/12/2026): mostrar a de cima e a do trecho era repetição. Fica só a do trecho escolhido (D14), com negrito, itálico, riscado e três pontinhos, que abrem as outras opções com o atalho de cada uma. Sem trecho escolhido, tudo continua ao alcance pelos atalhos e pelo menu "/". Em tela de toque, onde a do trecho não existe, a de cima continua, presa no alto.
- **Todo botão tem atalho.** Nenhum é dos que o navegador reserva para si (abrir, fechar e trocar de aba). A lista fica num lugar só, `ITENS_DA_BARRA` (`editor/formatar.ts`), de onde saem o botão, a dica e a tecla.
- **Tema** (dono, 24/12/2026): automático, claro ou escuro. O automático é o padrão e segue o aparelho; a escolha vira `data-tema` no `<html>` e fica guardada como a largura (D19).

### D21. Os sinais aparecem com dois cliques

Pedido do dono (24/12/2026), no lugar da margem da D9: "Eu quero ver os marcadores de formatação do texto quando eu der dois cliques nele. […] e ver nele mesmo, não precisa mostrar ao lado esquerdo."

- Dois cliques numa linha mostram **todos os sinais dela**, do começo e do meio, no próprio lugar. A palavra continua escolhida e a barra do trecho aparece, como em qualquer escolha.
- Eles ficam à vista até o cursor sair da linha, o texto perder o foco ou a pessoa apertar **Esc**.
- **À vista, são texto comum:** o cursor entra neles, e apagar ou escrever muda o que se vê. No começo do texto, o Backspace tira o começo inteiro da linha.
- **Escondidos,** valem as regras da D12, e o cursor não para antes do começo da linha: a seta para a esquerda sobe para a linha de cima, em vez de ficar parada num lugar que não se vê.
- A caixinha da tarefa, a tabela e o número da nota têm clique próprio e não mostram sinais.
- No celular continua a D13: um toque basta.

### D22. O Leaf não abre uma pasta inteira do aparelho

Decisão do dono (24/12/2026), ao ouvir a proposta de abrir uma pasta para o endereço mostrar o caminho: "Não quero abrir a pasta inteira".

- Os arquivos do aparelho continuam abertos **um por um**, cada um na sua aba (D15). Onde este documento ainda fala em "pasta local" (D6, D7, seções 4 e 5), leia-se arquivos soltos.
- O endereço fica como está (D20): só o nome, com "Pasta não informada".
- **Não muda a D16:** a barra lateral com as pastas do SEMPER é outro pedido e continua valendo para quando houver conexão.
- A próxima etapa ainda será escolhida pelo dono.

### D23. O Leaf instalado no Windows, primeira versão

Aprovada pelo dono (25/12/2026). É a casca da D3, em `src-tauri/`; o editor é o mesmo do navegador, que continua funcionando igual.

- **Arquivos:** `arquivos/nativos.ts` entrega o arquivo do Windows com a mesma forma do que o navegador entrega, e o resto do Leaf não vê diferença. O endereço mostra o caminho completo.
- **Só o que a pessoa escolheu:** a casca recusa ler ou gravar um caminho que não veio do seletor nem dos dois cliques.
- **Gravar** escreve ao lado e só então troca, para uma falha no meio não estragar o original.
- **Dois cliques num .md ou .txt** (o .txt, a pedido do dono) abrem no Leaf, numa aba da janela que já estiver aberta. O Windows pode manter o programa que a pessoa já usava; ela troca em "Abrir com".
- **Fechar a janela** pergunta por cada aba com mudanças; cancelar no meio mantém todas.
- **Links** abrem no navegador da pessoa, nunca dentro do Leaf.
- **Instala só para a conta da pessoa**, sem pedir administrador.
- **Fora desta versão:** login e sincronização com o SEMPER, celular, assinatura digital e atualização automática (esta veio depois: D25).

### D24. Atalhos de navegador, várias janelas e abas no alto da janela

Pedidos do dono (25/12/2026), com o Chrome como referência. Só no Leaf instalado: no navegador, essas teclas e a janela são dele.

- **Atalhos** das abas e das janelas, numa tabela só (`ui/useAtalhos.ts`). Recarregar (F5, Ctrl+R) fica desligado, porque fecharia as abas.
- **Várias janelas** (Ctrl+N, ou levar uma aba para outra). O programa continua um só, e a casca sabe que arquivos cada janela tem: um arquivo já aberto não abre em outra, e o que vem do Windows vai para a última janela usada.
- **Sem a barra de título do Windows:** as abas começam no alto, com minimizar, maximizar e fechar na mesma faixa. O ícone e o nome do Leaf saíram dela; já estão na barra de tarefas. Limite: parar o mouse no botão de maximizar não mostra os modelos de encaixe do Windows 11; as teclas Windows+setas e arrastar para a borda funcionam.
- **A setinha** lista os documentos abertos, também no navegador.

### D25. O Leaf se atualiza sozinho, pelo GitHub

Pedido do dono (25/12/2026): "que eu possa fazer por aqui, atualizar e ele mandar pra algum lugar pra instalar".

- **Onde:** nas Releases do repositório, com `npm run publicar`. O Leaf instalado consulta o `latest.json` da última ao abrir e a cada 4 horas.
- **Como:** baixa em segundo plano, avisa no pé da tela e instala em silêncio **ao fechar a última janela**. Assim nada interrompe a escrita, e as perguntas sobre o que não foi salvo já passaram.
- **Segurança:** o Leaf só aceita instalador assinado com a chave do dono, que não está no repositório. Perdida a chave, quem já tem o Leaf precisa instalar a versão seguinte à mão. Não é a assinatura digital paga: o aviso de "Editor desconhecido" continua na primeira instalação.
- **winget:** fica para depois, porque cada versão espera a aprovação da Microsoft.

### D26. AGPL-3.0 para quem usa, termo de contribuição para quem contribui

Decisão do dono (25/12/2026): quem usar o Leaf tem de abrir o código, e quem contribuir deixa o dono usá-lo como quiser.

- **Licença:** AGPL-3.0, com Mateus Freitas Gonçalves como titular.
- **[Termo de contribuição](../TERMO-DE-CONTRIBUICAO.md):** autorização ampla, e não cessão; quem contribui continua dono do trecho.
- **O aceite** é marcado no pedido de alteração, e fica registrado no GitHub. Sem ele, nada entra.

### D27. As marcas valem no meio da palavra

Pedido do dono (25/12/2026): a formatação de um pedaço da palavra não aparecia. O botão gravava `pala**vra**`, mas a leitura que veio do SEMPER só aceitava marca na borda da palavra.

- **Vale no meio:** `*`, `**`, `~~` e `==`, como no Markdown comum. O `_` não, para `contrato_final_v2` continuar texto.
- **Contas ficam como texto:** `a*b*c`, `10*20*30` e `a==b==c`.
- **A letra digitada logo depois de um destaque** continua nele, como antes.
- `formatacao.ts` e `aoVivo.ts` ficam diferentes dos do SEMPER até o dono decidir se leva a mudança para lá.

### D28. As boas-vindas só na primeira vez e depois de uma atualização

Pedido do dono (25/12/2026). A última versão usada fica guardada no aparelho; quando é a mesma, o Leaf abre num documento em branco.

### D29. Salvamento automático: cópias criptografadas, à parte do arquivo

Pedido do dono (25/12/2026). Só no Leaf instalado. Cada aba com mudanças tem uma cópia; o arquivo da pessoa só muda com o Ctrl+S.

- **Formato:** um arquivo `<id>.age` por documento, com nome sem significado, para o nome de um cliente não aparecer na pasta. Dentro, um JSON (`Copia`, em `regras/copias.ts`). O `age` é aberto e tem outros programas que o leem; escrever a nossa criptografia seria pior.
- **Chave:** criada no primeiro uso, fica no cofre de senhas do Windows. A pessoa a salva num arquivo, que o Leaf se recusa a pôr na pasta das cópias. Ao trazer a chave de outro computador, as cópias daqui passam para ela, e as chaves antigas continuam abrindo.
- **Pasta:** a escolhida nunca é criada de novo. Se sumiu, as cópias vão para uma reserva neste computador e voltam quando ela voltar.
- **Conflito:** cada cópia diz qual substituiu (`base`). Se uma veio da outra, vale a última; se as duas saíram da mesma, a pessoa escolhe. A que perde fica 30 dias para recuperar, como a de um documento salvo ou fechado sem salvar.
- **Sessão:** a casca anota os arquivos abertos (`sessao.json`) para reabri-los. O texto deles não vai para lá.
- **Limite:** ao fechar uma janela com outra ainda aberta, o que não foi salvo nela volta quando o Leaf abrir de novo, e não na hora.

### D30. O que veio da comparação com o MarkText

Pedido do dono (29/12/2026): da lista do que o MarkText tem e o Leaf não, entram PDF, HTML e impressão, corretor, zoom e letra, sumário e recolher seções, arquivos recentes, copiar e colar com formatação, tabelas (alinhar e arrastar), arrastar parágrafos, renomear e mover, textos antigos, e sublinhado, sobrescrito, subscrito, emojis e limpar formatação. O resto da lista fica de fora. Nenhum código veio de lá.

- **Clique fora do texto:** o editor ocupa a largura toda, e o CodeMirror leva o cursor à linha. Abaixo da última, nasce uma linha.
- **Ctrl+A** escolhe só o texto; **Ctrl+Shift+A**, o texto e o título (`editor/tituloJunto.ts`).
- **Aba para outra janela já aberta:** quem recebe pede a aba à janela de origem, e a casca a entrega (`levar_aba`).
- **Letra, tamanho, espaço e zoom** são da pessoa, e não do arquivo. O **corretor** é o do WebView2 ou do navegador.

### D31. Sublinhado, sobrescrito e subscrito são etiquetas do HTML

O Markdown não tem sinal para eles. `<u>`, `<sup>` e `<sub>` são o que o GitHub e o Obsidian mostram. Só essas três são lidas (`regras/etiquetas.ts`); qualquer outra continua texto.

### D32. Sumário, seções e blocos

- **Bloco** (`regras/blocos.ts`) é o que se arrasta: uma linha de texto, um item, uma tabela, um código ou uma citação. O título recolhido leva a seção.
- As linhas vazias entre blocos se acertam, e as listas numeradas são recontadas: arrastar nunca junta dois blocos num só.
- **Recolher** usa a peça oficial do CodeMirror (`@codemirror/language`) e não muda o arquivo. Uma seção recolhida que uma mudança tire do lugar se abre, para nunca esconder outro texto.

### D33. Alinhar e arrastar nas tabelas

Botões de alinhar a coluna, alças na borda para arrastar e Alt com as setas. O cabeçalho não sai do alto: no Markdown, a primeira linha é sempre ele.

### D34. HTML, PDF, papel e área de transferência

- Um só leitor, `regras/paraHtml.ts`, faz o HTML para os quatro. O estilo é o de `arquivos/folha.css`, que vai dentro do `.html` exportado.
- **PDF:** o próprio WebView2 grava (`pdf.rs`), em A4. No navegador, é pela janela de imprimir.
- **Copiar** leva o Markdown e o HTML. **Colar** passa o HTML por `turndown` (MIT). O que veio do próprio Leaf, ou de um editor de código, entra pelo texto.
- **Limites:** lista dentro de lista fica num nível só, e as imagens viram o endereço delas.

### D35. Recentes, renomear, mover e textos antigos

- **Recentes:** 15, em `sessao.json`, só no instalado. Dá para limpar a lista.
- **Renomear e mover** nunca passam por cima de outro arquivo. Entre discos, copia e só então tira o de antes.
- **Textos antigos:** UTF-16 com marca e, no que não é UTF-8, o ANSI do Windows (windows-1252). Salvar grava em UTF-8, e o pé da tela avisa antes. Um arquivo com byte zero não é texto, e é recusado.

### D36. A ligação com o SEMPER e a pasta criptografada

Combinado com o dono em 30/12/2026 e feito na D37 (com internet), na D38 e na D39 (sem internet). Substitui a D6.

**O que o dono decidiu**

- Ao ligar a conta, a pessoa **escolhe a pasta** da sincronia, de preferência fora das pastas do sistema e fácil de achar (ex.: `C:\SEMPER`).
- Baixam-se **todas as anotações que a pessoa vê** no SEMPER.
- Os arquivos ficam **criptografados** e só abrem no Leaf, com a conta ligada. Copiados para outro computador, não abrem. Os documentos comuns continuam abrindo sem conta.
- O **nome do arquivo é o código da anotação** no SEMPER (ex.: `A7K2QX`). No Leaf, a pessoa vê o título.
- **Sem internet**, a pessoa abre com um **PIN de quatro dígitos**. O Windows Hello pode ser oferecido, mas o programa também vai existir em outros sistemas: o desbloqueio tem de ficar pronto, ou fácil de fazer, para eles.
- **Prazo sem conexão: 15 dias.** Depois disso, só abre depois de conectar uma vez.
- **Cinco erros no PIN** travam o acesso sem internet: aí só abre com a conta e internet.
- O Leaf muda **só o texto, o título e a pasta** da anotação. Responsável, etiquetas e itens ligados ficam no SEMPER.
- As anotações **arquivadas não aparecem** no Leaf.

**O que foi proposto e o dono não contestou**

- O Leaf entra **direto, com a conta da pessoa** (senha e duas etapas), sem API nova. O banco mostra só o que ela já vê no site (D4).
- A chave **não vai por e-mail**. Ela é criada em cada computador no primeiro login e fica no cofre do sistema. Trocou de computador, a pessoa entra com a conta e baixa de novo, com outra chave.
- Apagar um arquivo da pasta não apaga no SEMPER: o Leaf baixa de novo.
- O que se escreve sem internet entra numa fila e sobe quando a conexão volta. Se outra pessoa mudou o mesmo texto, o Leaf pergunta qual fica.
- Quem perde o acesso ao escritório tem os arquivos apagados na próxima conexão. Sair da conta também apaga.
- As cópias automáticas (D29) não valem para as anotações do SEMPER.

**Como fazer valer em qualquer sistema**

- O PIN é a base, igual em todos. Windows Hello, Touch ID e os outros são um atalho a mais, atrás de uma mesma peça ("desbloquear"), com uma versão por sistema.
- O mesmo vale para o cofre da chave: Windows, macOS (Keychain) e Linux (Secret Service), atrás de uma peça só.
- O PIN tem só 10 mil combinações. Por isso ele **nunca é a chave** nem serve para gerá-la: só libera a que está no cofre.

**Ordem sugerida:** primeiro entrar, ver as pastas, abrir e salvar com internet; depois a pasta criptografada, o PIN e a fila de envio.

### D37. A primeira etapa da ligação: com internet

Feita em 30/12/2026, só no Leaf instalado. Nada mudou no SEMPER.

- **Uma camada só** fala com o SEMPER: `app/src/semper/banco.ts`, com as mesmas partes do Supabase que o site usa (`auth-js` e `postgrest-js`). O endereço e a chave ali são públicos, os mesmos que o site entrega a todo navegador.
- **A sessão** fica num arquivo criptografado, com a chave no cofre do sistema (`conta.rs`). A senha não é guardada. Sair vale só para este computador.
- **Conflito:** ao salvar, o Leaf relê a anotação e compara o título e o texto com o que viu por último. Mudou, pergunta qual fica. A gravação só vale se o `atualizado_em` ainda for o dessa leitura. Etiqueta ou participante que mudou lá não gera pergunta.
- **Anotação nova** só existe no SEMPER depois que a pessoa escreve algo (ver D38). O Leaf escolhe o `id`: repetir o envio não cria duas.
- **O texto do SEMPER não vai para as cópias automáticas** nem fica no disco. Por isso, o Leaf pergunta por ele ao fechar, e as abas do SEMPER não voltam na próxima vez. Com a pasta da D39, só pergunta o que depende da pessoa; as abas continuam sem voltar.
- **A conta saiu** (aqui, em outra janela ou no SEMPER): o que estava salvo sai da tela, e o que faltava salvar fica.

### D38. Os documentos do SEMPER se salvam sozinhos, com internet

Pedido do dono em 30/12/2026, antes da segunda etapa. Muda a D37, em que só o Ctrl+S gravava. Nada mudou no SEMPER.

- **Ritmo:** 1,5 segundo depois da última tecla, o mesmo do site, ou ao sair da janela. O Ctrl+S grava na hora.
- **Uma gravação de cada vez por aba.** O Leaf também lembra o que mandou por último: se a resposta se perde no caminho, a mudança de lá é reconhecida como da própria pessoa e não vira conflito.
- **Conflito:** pergunta uma vez. Cancelada a pergunta, aquela aba para de se salvar sozinha até o Ctrl+S. **Só leitura:** avisa uma vez e para.
- **Falha de conexão:** o motivo aparece no pé da janela, sem abrir pergunta. Tenta de novo a cada 15 segundos e quando a internet volta.
- **Anotação nova:** nasce no SEMPER quando a pessoa escreve algo. Sem título, vai como "Sem título", e o campo aparece vazio no Leaf, como no site.
- **Fechar:** o Leaf manda antes o que falta e só pergunta se não conseguir. Sem a pasta da D39, fechar sem conexão ainda perde o que não subiu.

### D39. Os documentos do SEMPER sem internet

A segunda etapa da D36, feita em 30/12/2026. Nada mudou no SEMPER.

**Onde fica cada coisa**

- **`src-tauri/src/guardadas.rs`** tem a chave, confere o PIN, lê e grava os arquivos. Recusa tudo enquanto a guarda está fechada.
- **No cofre do sistema**, num item só: a chave, o PIN embaralhado (scrypt), os erros, a última conexão, a conta e a pasta. Num arquivo, bastaria pôr de volta o de antes para zerar os erros ou o prazo.
- **Na pasta**, um arquivo `.leaf` por anotação (formato `age`), com o código dela no nome. A nova leva o `id` até ganhar um código. Cada um guarda o que o SEMPER tinha e, à parte, o que a pessoa escreveu e a pasta que escolheu, se ainda não subiram.
- **A pasta começa vazia.** Assim, tudo o que há nela é deste computador, e dois computadores não gravam por cima um do outro.

**Quando abre**

- **Com internet:** depois que o SEMPER responde a essa conta. Zera os erros, e o prazo de 15 dias recomeça.
- **Sem internet:** com o PIN, uma vez a cada abertura do Leaf. O erro é contado antes de conferir. Um relógio atrasado para antes da última conexão não abre.
- **Rede que não responde:** depois de 5 segundos, o Leaf oferece o PIN e continua tentando.
- **Outra conta:** a pasta não abre. A pessoa pode apagar o que há nela e começar a sua.
- **Outros sistemas e o Windows Hello:** o desbloqueio é uma função só (`desbloquear`). O Hello não foi feito.

**Como sobe e desce**

- **Escrever** guarda aqui antes de tentar o SEMPER. A falha que passa (conexão, servidor) deixa o texto à espera. A recusa que não passa (limite, permissão, anotação excluída) fica para a pessoa.
- **O que espera** sobe a cada 15 segundos, quando a internet volta e quando o Leaf abre, mesmo sem aba. Conflito ou recusa abre a anotação numa aba, e a pergunta é a da D37.
- **Baixar:** a lista vem com o `atualizado_em`, e só vem o texto do que mudou, 100 por vez. O que tem algo à espera não é baixado por cima, porque é pela versão guardada que se percebe o conflito.
- **Sumiu do SEMPER** (excluída, arquivada, ou sem acesso): o arquivo é apagado na próxima conexão. Se havia algo à espera, a pessoa decide antes.
- **Duas janelas:** uma só envia e baixa de cada vez. O texto de uma aba quem manda é ela.

**O que o PIN não protege:** quem entra na conta do Windows da pessoa, com internet, abre o SEMPER pelo Leaf sem PIN, como abriria o site já conectado. E um programa rodando nessa conta alcança o cofre. O PIN vale para o uso comum sem internet; contra o resto, a proteção é a senha do Windows.

---

## 4. Limites que a interface precisa mostrar

- `texto` tem teto de **200.000 caracteres** no banco. Um arquivo `.md` maior que isso abre no Leaf mas não sobe — a tela precisa avisar antes, não falhar no envio.
- `titulo` tem teto de **300 caracteres**.
- `anotacoes` liga-se a no máximo 50 itens e 20 participantes. No modo pasta local esses campos simplesmente não existem.

---

## 5. Estrutura prevista do repositório

```
leaf/
  app/                    interface React + TypeScript + Vite
    src/
      editor/             CodeMirror 6 e as regras portadas do SEMPER
      arquivos/           abrir, gravar e observar a pasta local
      dados/              documentos, pastas, etiquetas (contrato único)
      ui/                 peças de tela
  src-tauri/              casca Tauri (etapa 2)
  docs/
```

O Leaf **não** copia `PaginaModulo`, Kanban, permissões nem o painel de cartão do SEMPER: ele não é um módulo de gestão, é um editor de documentos.

---

## 6. O que ainda não está decidido

- Importar do Obsidian: não será abrindo a pasta existente no Leaf (D22). Se haverá outro jeito, **a confirmar com o dono**.

Identidade visual e formato de arquivo **já estão decididos** (D8 e D7): os do SEMPER.

---

## 7. O que ainda dá para trazer do SEMPER

Levantado em 28/11, do que sobrou de `regras/aoVivo.ts`, `regras/formatacao.ts`, `regras/pastas.ts` e do módulo Documentos.

| Peça | Para quê no Leaf |
|---|---|
| `soEscondido` nas setas | a seta não fazer uma parada que não se vê ao lado de um sinal escondido |
| `acompanharValor`, `caberNoLimite` | quando o arquivo muda por fora (outro programa, sincronização), aplicar só a diferença e respeitar o teto de 200.000 caracteres |
| `TextoFormatado` | o modo leitura, sem edição |
| `regras/pastas.ts` — `arvoreDePastas`, `caminhoDaPasta`, `pastasDescendentes`, `erroDoNomeDaPasta`, `erroAoMoverPasta` | a árvore de pastas do disco, já com as mensagens prontas |
| `regras/anotacaoEmMarkdown.ts` | o frontmatter, na ida e na volta |
| `ui/Etiquetas` | quando as etiquetas entrarem |

O que **não** se traz: `PaginaModulo`, Kanban, permissões por escritório e o painel de cartão — o Leaf não é módulo de gestão.
