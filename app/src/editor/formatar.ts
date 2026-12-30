// A barra de formatação do Leaf: os botões do SEMPER, na mesma ordem e com as mesmas regras
// (app/src/ui/base/TextoFormatado.tsx, a tabela BOTOES, e app/src/regras/formatacao.ts), e depois os que são só do Leaf.
//
// A regra é quem manda: cada botão só chama uma função pura de `regras/`, que recebe o texto e o
// trecho escolhido e devolve o texto novo com o trecho escolhido novo. Nada de manipular o texto à mão aqui.
import { alternarCodigoNoLeaf, alternarInicioNoLeaf, alternarMarcaNoLeaf, limparFormatacao, porNotaDeRodape, type MarcaDoLeaf } from '../regras/escritaNoLeaf';
import { linkPermitido, porLink, tirarLink, type Escolha } from '../regras/formatacao';

/** Os desenhos dos botões que não são letra. */
export type NomeDoIcone = 'texto' | 'lista' | 'numerada' | 'caixinha' | 'citacao' | 'codigo' | 'vinculo' | 'tachado' | 'realce' | 'rodape' | 'sublinhado' | 'sobrescrito' | 'subscrito' | 'limpar' | 'lupa' | 'novo' | 'abrir' | 'salvar' | 'fechar' | 'menu' | 'mais' | 'salvarComo' | 'manual' | 'sobre' | 'recuperar' | 'janela' | 'telaCheia' | 'minimizar' | 'maximizar' | 'restaurar' | 'setinha' | 'sumario' | 'imprimir' | 'exportar' | 'pastas' | 'conta' | 'atualizar';

/** Um botão da barra. Sem `regra`, ele precisa de algo antes de agir (o Link pede o endereço). */
export interface ItemDaBarra {
  nome: string;
  /** O atalho, como se mostra à pessoa. Nenhum é dos que o navegador reserva (abrir, fechar e trocar de aba). */
  atalho: string;
  /** Se fica à vista na barra do trecho; os outros ficam nos três pontinhos. */
  direto?: true;
  /** O desenho em letra (o B e o I), quando o botão não usa ícone. */
  letra?: string;
  /** O desenho em ícone. */
  icone?: NomeDoIcone;
  /** O que o botão faz com o texto e o trecho escolhido. */
  regra?: (escolha: Escolha) => Escolha;
  /** A marca que, sem nada escolhido, vale para o que se digitar, em vez de a regra pôr os sinais vazios no texto. */
  marca?: MarcaDoLeaf;
  /** Se, sem ser uma marca, vale também dentro de uma célula de tabela. */
  naCelula?: true;
}

/**
 * Os nove botões do SEMPER, na ordem dele (negrito, itálico, cabeçalho, lista, lista numerada, lista de tarefas, citação,
 * código e link), e depois os do Leaf.
 */
export const ITENS_DA_BARRA: ItemDaBarra[] = [
  { nome: 'Negrito', atalho: 'Ctrl+B', direto: true, letra: 'B', marca: 'negrito', regra: escolha => alternarMarcaNoLeaf(escolha, 'negrito') },
  { nome: 'Itálico', atalho: 'Ctrl+I', direto: true, letra: 'I', marca: 'italico', regra: escolha => alternarMarcaNoLeaf(escolha, 'italico') },
  { nome: 'Cabeçalho', atalho: 'Ctrl+Shift+2', icone: 'texto', regra: escolha => alternarInicioNoLeaf(escolha, 'titulo') },
  { nome: 'Lista', atalho: 'Ctrl+Shift+8', icone: 'lista', regra: escolha => alternarInicioNoLeaf(escolha, 'lista') },
  { nome: 'Lista numerada', atalho: 'Ctrl+Shift+7', icone: 'numerada', regra: escolha => alternarInicioNoLeaf(escolha, 'numerada') },
  { nome: 'Lista de tarefas', atalho: 'Ctrl+Shift+9', icone: 'caixinha', regra: escolha => alternarInicioNoLeaf(escolha, 'tarefa') },
  { nome: 'Citação', atalho: 'Ctrl+Shift+.', icone: 'citacao', regra: escolha => alternarInicioNoLeaf(escolha, 'citacao') },
  { nome: 'Código', atalho: 'Ctrl+E', icone: 'codigo', marca: 'codigo', regra: alternarCodigoNoLeaf },
  { nome: 'Link', atalho: 'Ctrl+K', icone: 'vinculo' },
  { nome: 'Riscado', atalho: 'Ctrl+Shift+X', direto: true, icone: 'tachado', marca: 'tachado', regra: escolha => alternarMarcaNoLeaf(escolha, 'tachado') },
  { nome: 'Marca-texto', atalho: 'Ctrl+Shift+H', icone: 'realce', marca: 'realce', regra: escolha => alternarMarcaNoLeaf(escolha, 'realce') },
  { nome: 'Nota de rodapé', atalho: 'Ctrl+Shift+F', icone: 'rodape', regra: porNotaDeRodape },
  { nome: 'Sublinhado', atalho: 'Ctrl+U', icone: 'sublinhado', marca: 'sublinhado', regra: escolha => alternarMarcaNoLeaf(escolha, 'sublinhado') },
  { nome: 'Sobrescrito', atalho: 'Ctrl+Shift+6', icone: 'sobrescrito', marca: 'sobrescrito', regra: escolha => alternarMarcaNoLeaf(escolha, 'sobrescrito') },
  { nome: 'Subscrito', atalho: 'Ctrl+Shift+5', icone: 'subscrito', marca: 'subscrito', regra: escolha => alternarMarcaNoLeaf(escolha, 'subscrito') },
  { nome: 'Limpar formatação', atalho: 'Ctrl+\\', icone: 'limpar', naCelula: true, regra: limparFormatacao }
];

/** O nome que o leitor de tela lê e a dica que aparece. */
export const rotuloDe = ({ nome, atalho }: Pick<ItemDaBarra, 'nome' | 'atalho'>) => `${nome} (${atalho})`;

/** O atalho no jeito de escrever do CodeMirror: "Ctrl+Shift+X" vira "Mod-Shift-x". */
export const teclaDe = ({ atalho }: ItemDaBarra) => atalho.replace('Ctrl', 'Mod').replaceAll('+', '-').replace(/[A-Z]$/, letra => letra.toLowerCase());

/** Aplica uma regra da barra ao texto, devolvendo o texto e o trecho escolhido novos. */
export function aplicarRegra(texto: string, inicio: number, fim: number, regra: (escolha: Escolha) => Escolha): Escolha {
  return regra({ texto, inicio, fim });
}

/** O que fazer quando a pessoa aperta o botão (ou o atalho) do link. */
export type ResultadoDoLink =
  | { tipo: 'tirar'; escolha: Escolha }
  | { tipo: 'pedir' }
  | { tipo: 'por'; escolha: Escolha }
  | { tipo: 'recusado'; motivo: string };

/**
 * Decide o que o Link faz antes de pedir qualquer coisa: sobre um link já escrito, tira; fora dele, pede o endereço.
 * As mensagens de recusa são as mesmas do SEMPER.
 */
export function comecarLink(escolha: Escolha): ResultadoDoLink {
  const semLink = tirarLink(escolha);
  if (semLink) return { tipo: 'tirar', escolha: semLink };
  return { tipo: 'pedir' };
}

/** Termina o Link com o endereço que a pessoa escreveu. */
export function terminarLink(escolha: Escolha, escrito: string): ResultadoDoLink {
  const endereco = linkPermitido(escrito);
  if (!endereco) {
    return { tipo: 'recusado', motivo: 'Esse endereço não vira link. Use um endereço completo, começando com https://, http:// ou mailto:.' };
  }
  const comLink = porLink(escolha, endereco);
  if (!comLink) {
    return { tipo: 'recusado', motivo: 'Esse trecho não vira link: ele tem colchetes ou pega parte de um link já escrito. Escolha outro trecho.' };
  }
  return { tipo: 'por', escolha: comLink };
}
