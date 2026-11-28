# Leaf

Leitor e editor de documentos Markdown para o computador. Funciona **offline**, abre pastas de `.md` direto do disco e, quando há internet, sincroniza com o **SEMPER**.

O Leaf é o primeiro dos *módulos que podem ser abertos individualmente* do futuro programa do SEMPER para computador.

---

## Estado atual

| | |
|---|---|
| Repositório | criado |
| Arquitetura | registrada em [docs/ARQUITETURA.md](docs/ARQUITETURA.md) |
| Editor ao vivo | **funcionando** — regras do SEMPER portadas, 298 testes passando |
| Pastas no disco | próxima etapa |
| Casca Tauri | etapa 2 |
| Sync com o SEMPER | etapa 3 |

### O que já funciona

- O documento é **Markdown puro**; o editor mostra formatado e esconde a marcação: títulos, negrito, itálico, tachado, código embutido, listas com bolinha, listas de tarefas com caixinha clicável, citação, blocos de código, tabela e linha divisória.
- **Barra de formatação** com os nove botões do SEMPER (negrito, itálico, cabeçalho, lista, lista numerada, lista de tarefas, citação, código e link) e os atalhos **Ctrl+B** e **Ctrl+I**. Sem nada selecionado, a marca entra e o cursor fica no meio, pronto para escrever.
- **A mesma diagramação do SEMPER:** título grande editável no lugar, a barra de formatação logo abaixo (ícones discretos, presa no alto ao rolar) e depois o texto.
- **Margem à esquerda:** o texto fica alinhado numa coluna com uma faixa reservada à esquerda. Levando o cursor para a beirada esquerda de uma linha, o sinal daquela linha (`#`, `-`, `>`, `- [ ] `) aparece nessa faixa — **sem empurrar o texto** — e ali o Backspace tira o sinal e o que se digita entra no lugar. Fora da beirada, o sinal fica escondido, como no SEMPER. Sem botão, sem comando.
- O desenho vem das mesmas regras do SEMPER (`app/src/regras/aoVivo.ts` e `formatacao.ts`), copiadas com a origem anotada no topo de cada arquivo. Os 287 testes dessas regras rodam aqui, iguais aos de lá.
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

As versões do CodeMirror são as mesmas do SEMPER, de propósito: as regras dependem do comportamento de decoração daquelas versões.

---

## O que o Leaf é

Um aplicativo de janela própria, com ícone no menu Iniciar, que:

- abre uma **pasta** de arquivos `.md` no computador e edita com formatação visível — o texto continua sendo Markdown puro no arquivo;
- funciona **sem internet**, sem login e sem instalar servidor;
- guarda as anotações do SEMPER localmente (espelho) e as envia quando a conexão volta;
- exporta para `.md`, `.html` e PDF.

## O que o Leaf não é

- **Não é uma reescrita do editor.** O SEMPER já tem o editor ao vivo (`regras/aoVivo.ts` e `regras/formatacao.ts`, CodeMirror 6, com testes). O Leaf reaproveita as mesmas regras, para o comportamento ser idêntico nos dois lugares.
- **Não inventa uma API própria.** A sincronização fala com o Supabase do SEMPER, com as mesmas tabelas e as mesmas regras de acesso por escritório.
- **Não usa Tailwind** nem biblioteca de estilo. Os tokens visuais são os mesmos do SEMPER.

---

## Roteiro

1. **Núcleo web** — app React + TypeScript + Vite rodando no navegador, com o editor ao vivo portado do SEMPER e uma pasta local aberta.
2. **Casca Tauri** — o mesmo código embrulhado num `.exe` de ~10 MB, com janela própria e acesso nativo a arquivos.
3. **Login e espelho** — entrar com a conta do SEMPER e manter as anotações no disco, cifradas, só as que a pessoa abriu.
4. **Sincronização** — fila de envio, detecção de edição concorrente e resolução por escolha da pessoa.

Detalhes de cada etapa, e o porquê de cada decisão, em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

---

## Documentos

- [ARQUITETURA.md](docs/ARQUITETURA.md) — o que já existe no SEMPER, as decisões e o modelo de dados
- [AGENTS.md](AGENTS.md) — como trabalhar neste repositório, incluindo a regra de nunca editar o SEMPER direto

## Licença

A definir pelo dono do projeto. O repositório é público apenas para leitura e discussão; isso não concede licença de uso.
