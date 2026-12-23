// O menu "/": o que ele oferece e o que cada escolha faz com o texto. Só do Leaf.
import { comecoDaLinha, type Escolha } from './formatacao';
import { escreverTabela } from './tabela';

export interface ItemDoMenu {
  nome: string;
  /** Como o item se escreve em Markdown, para quem quiser aprender. */
  sinal: string;
  /** Outras palavras que acham o item. */
  palavras: string;
  /** Recebe o texto já sem o "/busca", com o cursor onde ele estava. */
  aplicar: (escolha: Escolha) => Escolha;
}

/** A linha do cursor: onde começa, onde termina e o sinal que ela já tem no começo. */
function linhaDe({ texto, inicio }: Escolha) {
  const de = texto.slice(0, inicio).lastIndexOf('\n') + 1;
  const proxima = texto.indexOf('\n', inicio);
  const ate = proxima === -1 ? texto.length : proxima;
  return { de, ate, prefixo: comecoDaLinha(texto.slice(de, ate)) };
}

/** Troca o sinal do começo da linha ("" para texto comum), e o cursor fica no mesmo lugar do texto. */
const comecarCom = (sinal: string) => (escolha: Escolha): Escolha => {
  const { de, prefixo } = linhaDe(escolha);
  const conteudo = de + prefixo.length;
  const cursor = de + sinal.length + Math.max(0, escolha.inicio - conteudo);
  return { texto: escolha.texto.slice(0, de) + sinal + escolha.texto.slice(conteudo), inicio: cursor, fim: cursor };
};

/**
 * Põe um bloco no lugar da linha vazia ou depois da linha escrita, separado do que há em volta por uma linha em branco. O
 * cursor vai para `cursor`, contado do começo do bloco.
 */
const porBloco = (bloco: string, cursor: number) => (escolha: Escolha): Escolha => {
  const { texto } = escolha;
  const { de, ate, prefixo } = linhaDe(escolha);
  const vazia = texto.slice(de + prefixo.length, ate).trim() === '';
  let antes = vazia ? texto.slice(0, de) : texto.slice(0, ate) + '\n';
  if (antes && !/^\n$|\n\n$/.test(antes)) antes += '\n';
  let depois = texto.slice(ate);
  if (!/^\n(\n|$)/.test(depois)) depois = '\n' + depois;
  const onde = antes.length + cursor;
  return { texto: antes + bloco + depois, inicio: onde, fim: onde };
};

const TABELA_NOVA = escreverTabela({ colunas: [null, null], linhas: [['', ''], ['', '']] });
const DIVISORIA = '---';
const CERCA = '```';

export const ITENS_DO_MENU: ItemDoMenu[] = [
  { nome: 'Título 1', sinal: '#', palavras: 'cabeçalho', aplicar: comecarCom('# ') },
  { nome: 'Título 2', sinal: '##', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('## ') },
  { nome: 'Título 3', sinal: '###', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('### ') },
  { nome: 'Texto comum', sinal: '', palavras: 'parágrafo normal', aplicar: comecarCom('') },
  { nome: 'Lista', sinal: '-', palavras: 'bolinha marcadores tópicos', aplicar: comecarCom('- ') },
  { nome: 'Lista numerada', sinal: '1.', palavras: 'números', aplicar: comecarCom('1. ') },
  { nome: 'Lista de tarefas', sinal: '- [ ]', palavras: 'caixinha afazeres', aplicar: comecarCom('- [ ] ') },
  { nome: 'Citação', sinal: '>', palavras: '', aplicar: comecarCom('> ') },
  { nome: 'Tabela', sinal: '| |', palavras: 'linhas colunas', aplicar: porBloco(TABELA_NOVA, 0) },
  { nome: 'Bloco de código', sinal: CERCA, palavras: '', aplicar: porBloco(`${CERCA}\n\n${CERCA}`, CERCA.length + 1) },
  { nome: 'Linha divisória', sinal: DIVISORIA, palavras: 'separador', aplicar: porBloco(DIVISORIA, DIVISORIA.length + 1) }
];

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Os itens em que alguma palavra começa pelo que se escreveu depois do "/", sem ligar para acento nem maiúscula. */
export function itensDoMenu(busca: string): ItemDoMenu[] {
  const procurado = semAcento(busca);
  return ITENS_DO_MENU.filter(({ nome, palavras }) => semAcento(`${nome} ${palavras}`).split(' ').some(p => p.startsWith(procurado)));
}
