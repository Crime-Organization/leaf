/** O documento que aparece na primeira vez, escrito para mostrar o que o editor ao vivo faz. */
export const TITULO_DE_BOAS_VINDAS = 'Bem-vindo ao Leaf';

export const TEXTO_DE_BOAS_VINDAS = `Este é o editor do Leaf: **o texto continua sendo Markdown puro**, mas você vê o documento formatado enquanto escreve. Nada de marcação à mostra.

Para formatar sem decorar a sintaxe, use a **barra acima do texto** — ou os atalhos **Ctrl+B** (negrito) e **Ctrl+I** (itálico). Se não houver nada selecionado, o que você escrever em seguida já sai formatado.

Escreva **/** numa linha para abrir o menu do que inserir: títulos, listas, tabela. No computador, escolha um trecho e a barra aparece junto dele. A lupa no alto, ou **Ctrl+F**, localiza e substitui.

No alto ficam **novo**, **abrir** (Ctrl+O) e **salvar** (Ctrl+S). O documento é um arquivo .md comum, no seu aparelho, e cada um que você abre fica numa aba.

Os sinais do Markdown ficam guardados na **margem à esquerda**. Leve o cursor para a beirada esquerda de uma linha e o sinal dela aparece ali, na margem, sem empurrar o texto: o "#", o "-", o ">" ficam à vista. Nessa posição, o Backspace tira o sinal e o que você digitar entra no lugar dele. Saindo da beirada, o sinal volta a se esconder. No celular não há margem: toque numa linha para ver os sinais dela.

## O que já funciona

A formatação aparece sozinha, na linha em que você está e nas outras também:

- negrito, *itálico* e ~~tachado~~;
- \`código embutido\` no meio da frase;
- listas com bolinha;
- listas de tarefas, que se marcam com um clique:

- [x] abrir o Leaf
- [ ] escrever a primeira anotação
- [ ] escolher a pasta dos documentos

Listas numeradas ficam assim:

1. o número continua visível de propósito;
2. para você saber onde está.

## Citações, código e tabelas

> Uma citação aparece com a barra verde ao lado, e a marcação some.

Blocos de código mantêm o texto literal:

\`\`\`
function somar(a, b) {
  return a + b;
}
\`\`\`

| Recurso | Situação |
| --- | --- |
| Editor ao vivo | pronto |
| Tabela que se edita no lugar | pronto |
| Abrir e salvar arquivos .md | pronto |
| Pastas no disco | próxima etapa |
| Sincronizar com o SEMPER | depois |

## Títulos

# Nível 1
## Nível 2
### Nível 3

E uma linha divisória:

---

O texto abaixo do cursor é todo seu. Apague o que quiser.
`;
