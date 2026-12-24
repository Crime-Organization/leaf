// A barra de formatação do Leaf: os botões do SEMPER, na mesma ordem e com as mesmas regras
// (app/src/ui/base/TextoFormatado.tsx, a tabela BOTOES, e app/src/regras/formatacao.ts), e depois os que são só do Leaf.
//
// A regra é quem manda: cada botão só chama uma função pura de `regras/`, que recebe o texto e o
// trecho escolhido e devolve o texto novo com o trecho escolhido novo. Nada de manipular o texto à mão aqui.
import { alternarCodigoNoLeaf, alternarInicioNoLeaf, alternarMarcaNoLeaf, porNotaDeRodape, type MarcaDoLeaf } from '../regras/escritaNoLeaf';
import { linkPermitido, porLink, tirarLink, type Escolha } from '../regras/formatacao';

/** Os desenhos dos botões que não são letra. */
export type NomeDoIcone = 'texto' | 'lista' | 'numerada' | 'caixinha' | 'citacao' | 'codigo' | 'vinculo' | 'tachado' | 'realce' | 'rodape' | 'lupa' | 'novo' | 'abrir' | 'salvar' | 'fechar' | 'largura';

/** Um botão da barra. Sem `regra`, ele precisa de algo antes de agir (o Link pede o endereço). */
export interface ItemDaBarra {
  /** O nome que o leitor de tela lê e a dica que aparece: em português, com o atalho quando há. */
  rotulo: string;
  /** O desenho em letra (o B e o I), quando o botão não usa ícone. */
  letra?: string;
  /** O desenho em ícone. */
  icone?: NomeDoIcone;
  /** O que o botão faz com o texto e o trecho escolhido. */
  regra?: (escolha: Escolha) => Escolha;
  /** A marca que, sem nada escolhido, vale para o que se digitar, em vez de a regra pôr os sinais vazios no texto. */
  marca?: MarcaDoLeaf;
}

/**
 * Os nove botões do SEMPER, na ordem dele (negrito, itálico, cabeçalho, lista, lista numerada, lista de tarefas, citação,
 * código e link), e os três do Leaf.
 */
export const ITENS_DA_BARRA: ItemDaBarra[] = [
  { rotulo: 'Negrito (Ctrl+B)', letra: 'B', marca: 'negrito', regra: escolha => alternarMarcaNoLeaf(escolha, 'negrito') },
  { rotulo: 'Itálico (Ctrl+I)', letra: 'I', marca: 'italico', regra: escolha => alternarMarcaNoLeaf(escolha, 'italico') },
  { rotulo: 'Cabeçalho', icone: 'texto', regra: escolha => alternarInicioNoLeaf(escolha, 'titulo') },
  { rotulo: 'Lista', icone: 'lista', regra: escolha => alternarInicioNoLeaf(escolha, 'lista') },
  { rotulo: 'Lista numerada', icone: 'numerada', regra: escolha => alternarInicioNoLeaf(escolha, 'numerada') },
  { rotulo: 'Lista de tarefas', icone: 'caixinha', regra: escolha => alternarInicioNoLeaf(escolha, 'tarefa') },
  { rotulo: 'Citação', icone: 'citacao', regra: escolha => alternarInicioNoLeaf(escolha, 'citacao') },
  { rotulo: 'Código', icone: 'codigo', marca: 'codigo', regra: alternarCodigoNoLeaf },
  { rotulo: 'Link', icone: 'vinculo' },
  { rotulo: 'Riscado (Ctrl+Shift+X)', icone: 'tachado', marca: 'tachado', regra: escolha => alternarMarcaNoLeaf(escolha, 'tachado') },
  { rotulo: 'Marca-texto (Ctrl+Shift+H)', icone: 'realce', marca: 'realce', regra: escolha => alternarMarcaNoLeaf(escolha, 'realce') },
  { rotulo: 'Nota de rodapé', icone: 'rodape', regra: porNotaDeRodape }
];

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
