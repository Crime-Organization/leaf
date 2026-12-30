# Leaf

Leitor e editor de documentos Markdown de download gratuito para qualquer pessoa. **Por agora, no computador e no navegador**; o aplicativo de celular (Android e iPhone) fica para depois. Vai funcionar **offline**, abrindo os `.md` do próprio aparelho; a entrada com a conta do **SEMPER** vem no futuro.

O Leaf é o primeiro dos *módulos que podem ser abertos individualmente* do futuro programa do SEMPER para computador.

---

## Estado atual

| | |
|---|---|
| Repositório | criado |
| Arquitetura | registrada em [docs/ARQUITETURA.md](docs/ARQUITETURA.md) |
| Editor ao vivo | **funcionando** — regras do SEMPER portadas e testadas |
| Abrir e salvar `.md`, em abas | **funcionando** |
| Abrir uma pasta inteira do aparelho | recusado pelo dono (24/12/2026; ver D22) |
| Leaf instalado no Windows (Tauri) | **primeira versão**, para o dono testar |
| Ligação com o SEMPER, com internet | **primeira versão**: entrar, ver as pastas, abrir e salvar, também sozinho (D37 e D38) |
| Documentos do SEMPER sem internet | **primeira versão**: pasta criptografada, PIN e envio quando a conexão volta (D39) |

### O que já funciona

- O documento é **Markdown puro**; o editor mostra formatado e esconde a marcação: títulos, negrito, itálico, tachado, código embutido, listas com bolinha, listas de tarefas com caixinha clicável, citação, blocos de código, tabela e linha divisória.
- **Sublinhado, sobrescrito, subscrito, emojis** (`:` e o nome) e **limpar formatação**.
- **Barra de formatação junto do trecho escolhido**, no computador: negrito, itálico, riscado e três pontinhos, que abrem o resto (cabeçalho, listas, citação, código, link, marca-texto e nota de rodapé). Cada opção tem atalho, mostrado ao lado dela. Sem nada selecionado, o atalho vale para o que se escrever em seguida, sem sinais à mostra.
- **Abrir e salvar** arquivos `.md` e `.txt` do aparelho (Ctrl+O e Ctrl+S), com aviso antes de perder mudanças. **Salvar como** (F12) pergunta onde gravar. No Chrome e no Edge do computador, grava no próprio arquivo; nos outros navegadores, salvar baixa uma cópia.
- **Salvamento automático** (no programa instalado): o que não foi salvo fica guardado, criptografado, na pasta que a pessoa escolher, e volta na próxima vez. A chave pode ser salva para abrir as cópias em outro computador. O formato é o [age](https://age-encryption.org), aberto.
- **Arquivos recentes, renomear e mover** (no programa instalado). Textos antigos, que não são UTF-8, também abrem.
- **Imprimir e exportar** em HTML e, no programa instalado, em PDF. **Copiar e colar com a formatação** do Word, do Google Docs, do Excel e das páginas.
- **Sumário** ao lado do texto, **seções que se recolhem** e **blocos que se arrastam** para mudar de lugar.
- **Abas:** cada documento aberto fica na sua, com um ponto nas que têm mudanças por salvar; o **+** abre outra, e o **x** ou o botão do scroll do mouse fecha. Arrastar muda a ordem, o botão direito traz mais opções e a setinha lista todas.
- **No Leaf instalado**, as abas ficam no alto da própria janela, com os atalhos dos navegadores (Ctrl+T, Ctrl+W, Ctrl+Tab…), e há **várias janelas** (Ctrl+N), para trabalhar lado a lado.
- **Endereço** do arquivo, abaixo das abas. No Leaf instalado, é o caminho completo; o navegador só informa o nome, então ali a pasta aparece como "não informada".
- **Menu** no alto, à direita: abrir, salvar, salvar como, localizar e substituir, a largura do texto, o tema e o **manual de uso** (`app/src/ui/manual.md`), com todas as opções, atalhos e limites.
- **Marca-texto** (`==assim==`) e **títulos de seis níveis** (`#` a `######`).
- **Caixas de destaque** em cinco tipos (nota, dica, importante, atenção e cuidado), no formato do GitHub e do Obsidian (`> [!NOTE]`), com título opcional.
- **Notas de rodapé** (`[^1]`): o botão põe o número no texto e abre o lugar da nota no fim; clicar no número leva à nota, e o número dela volta ao texto.
- **Menu "/":** numa linha, "/" abre a lista do que inserir (títulos, listas, citação, caixas, nota de rodapé, tabela, código, divisória), com busca pelo nome.
- **Tabela editável no lugar:** Tab e Enter andam pelas células e criam linhas; os botões embaixo põem e tiram linhas e colunas e as alinham; as alças na borda as arrastam.
- **Localizar e substituir** (Ctrl+F ou pelo menu), só no que se vê: os sinais escondidos ficam de fora.
- **Listas:** o Enter continua a lista (bolinha, número ou tarefa) e, num item vazio, sai dela.
- **Apagar** ao lado de um negrito, itálico ou código não estraga a formatação.
- **Link:** o botão pede o endereço numa janela do próprio Leaf, e Ctrl+clique abre o link (só `https`, `http` e `mailto`).
- **A mesma diagramação do SEMPER:** título grande editável no lugar e, depois, o texto. Em tela de toque há uma barra de formatação entre os dois.
- **Largura do texto** à escolha, no menu do alto: estreita, normal, larga ou janela inteira. A escolha fica guardada no aparelho.
- **Letra, tamanho, espaço entre linhas, zoom e corretor ortográfico**, no mesmo menu.
- **Tema** automático (o do aparelho), claro ou escuro, no mesmo menu. Também fica guardado no aparelho.
- **Dois cliques mostram os sinais** da linha (`#`, `-`, `**`, `- [ ]`) no próprio texto, e ali eles se editam como texto comum. Ao sair da linha, ou com Esc, eles se escondem de novo.
- **No celular**, basta tocar na linha para ver os sinais dela.
- O desenho vem das mesmas regras do SEMPER (`app/src/regras/aoVivo.ts` e `formatacao.ts`), copiadas com a origem anotada no topo de cada arquivo. Os testes dessas regras rodam aqui, iguais aos de lá.
- Contagem de palavras, caracteres e tempo de leitura no pé.

### Como rodar

```
cd app
npm install
npm run dev        # abre em http://localhost:8100
```

Outros comandos:

```
npm run verificar  # tipos + testes
npm run testar     # só os testes
npm run build      # build de produção em app/dist
```

### Como gerar o instalador do Windows

Precisa do [Rust](https://rustup.rs) e das ferramentas de C++ da Microsoft (Build Tools do Visual Studio).

```
cd app
npm run instalador    # sai em src-tauri/target/release/bundle/nsis/
```

Para publicar uma versão, aumente a de `app/package.json`, faça o commit e o push, e rode, em `app`:

```
npm run publicar -- "O que mudou"
```

Ele testa, gera o instalador assinado e o põe nas [versões publicadas](https://github.com/Crime-Organization/leaf/releases); os Leafs instalados se atualizam sozinhos. Precisa da chave de atualização (`~/.tauri/leaf.key`), que fica só com o dono e nunca vai ao Git.

O instalador não vai ao Git. Ele não tem assinatura digital: o Windows mostra "Editor desconhecido". Os testes da casca rodam com `cargo test`, dentro de `src-tauri`.

As versões do CodeMirror são as mesmas do SEMPER, de propósito: as regras dependem do comportamento de decoração daquelas versões.

---

## O que o Leaf é

Um aplicativo de janela própria, com ícone no menu Iniciar, que:

- abre arquivos `.md` do computador, um por aba, e edita com formatação visível — o texto continua sendo Markdown puro no arquivo;
- funciona **sem internet**, sem login e sem instalar servidor;
- abre e salva as anotações do SEMPER, com a conta da pessoa, também sem internet (ver D39);
- exporta para `.md`, `.html` e PDF.

## O que o Leaf não é

- **Não é uma reescrita do editor.** O SEMPER já tem o editor ao vivo (`regras/aoVivo.ts` e `regras/formatacao.ts`, CodeMirror 6, com testes). O Leaf reaproveita as mesmas regras, para o comportamento ser idêntico nos dois lugares.
- **Não inventa uma API própria.** A sincronização fala com o Supabase do SEMPER, com as mesmas tabelas e as mesmas regras de acesso por escritório.
- **Não usa Tailwind** nem biblioteca de estilo. Os tokens visuais são os mesmos do SEMPER.

---

## Roteiro

Decidido pelo dono em 23/12/2026 (ver D11 em [docs/ARQUITETURA.md](docs/ARQUITETURA.md)). O editor cresce nesta ordem:

1. menu "/", barra ao selecionar, edição de tabela, localizar e substituir (**pronto**);
2. marca-texto, riscado, mais níveis de título, caixas de destaque, notas de rodapé (**pronto**);
3. sumário, recolher seções, arrastar parágrafos (**pronto**);
4. ligações `[[` e quem aponta para o documento.

Por enquanto o editor é só de texto, tabelas e formatação: sem quadro branco, bancos de dados ou opções de imagem.

As etapas do programa:

1. **Núcleo web** — app React + TypeScript + Vite rodando no navegador, com o editor ao vivo portado do SEMPER, abrindo e salvando arquivos `.md` em abas. Abrir uma pasta inteira saiu do plano (ver D22).
2. **Casca Tauri** — o mesmo código embrulhado num `.exe` de ~10 MB, com janela própria e acesso nativo a arquivos. Android e iPhone ficam **adiados** (decisão do dono, 24/12/2026; ver D17).
3. **Login e espelho** — entrar com a conta do SEMPER e navegar pelas pastas de lá; baixar as anotações que a pessoa vê para uma pasta escolhida por ela, criptografadas, com PIN para abrir sem internet (ver D36 e D39).
4. **Sincronização** — fila de envio, detecção de edição concorrente e resolução por escolha da pessoa.

Detalhes de cada etapa, e o porquê de cada decisão, em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

---

## Documentos

- [ARQUITETURA.md](docs/ARQUITETURA.md) — o que já existe no SEMPER, as decisões e o modelo de dados
- [AGENTS.md](AGENTS.md) — como trabalhar neste repositório, incluindo a regra de nunca editar o SEMPER direto

## Licença

Copyright (C) 2026 Mateus Freitas Gonçalves.

O Leaf é software livre, sob a [GNU Affero General Public License, versão 3](LICENSE) (AGPL-3.0). Você pode usá-lo, estudá-lo, modificá-lo e distribuí-lo. Se distribuir o Leaf, ou uma versão modificada, ou oferecer uma versão modificada pela internet, tem de entregar o código dela sob a mesma licença. Ele vem **sem garantia nenhuma**.

As bibliotecas de terceiros seguem as licenças delas.

## Contribuir

Contribuições são bem-vindas, com uma condição: aceitar o [Termo de Contribuição](TERMO-DE-CONTRIBUICAO.md). O trecho continua seu, mas você autoriza o titular do Leaf a usá-lo como quiser, inclusive fora da AGPL-3.0. O aceite é marcado no próprio pedido de alteração.
