# Leaf

Leitor e editor de documentos Markdown para o computador. Funciona **offline**, abre pastas de `.md` direto do disco e, quando há internet, sincroniza com o **SEMPER**.

O Leaf é o primeiro dos *módulos que podem ser abertos individualmente* do futuro programa do SEMPER para computador.

---

## Estado atual

| | |
|---|---|
| Repositório | criado |
| Arquitetura | registrada em [docs/ARQUITETURA.md](docs/ARQUITETURA.md) |
| Editor | **a portar** — vem das regras puras do SEMPER |
| Aplicativo | ainda não tem código |

Este repositório nasceu com o levantamento do módulo de Documentos do SEMPER e as decisões de arquitetura. O código do aplicativo começa na etapa 1 do roteiro, abaixo.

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
