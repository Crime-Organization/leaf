// O menu "/": o que ele oferece e o que cada escolha faz com o texto. Só do Leaf.
import { semAcento } from './emojis';
import { porNotaDeRodape } from './escritaNoLeaf';
import type { Escolha } from './formatacao';
import { CAIXAS, COMECO_DA_CAIXA, comecoNoLeaf } from './leituraDoLeaf';
import { escreverTabela } from './tabela';

export interface ItemDoMenu {
  nome: string;
  /** Como o item se escreve em Markdown, para quem quiser aprender. */
  sinal: string;
  /** Outras palavras que acham o item. */
  palavras: string;
  /** Recebe o texto já sem o "/busca", com o cursor onde ele estava. */
  aplicar: (escolha: Escolha) => Escolha;
  /** Se o que ele põe abre outra lista. */
  abreLista?: true;
}

/** A linha do cursor: onde começa, onde termina e o sinal que ela já tem no começo. */
function linhaDe({ texto, inicio }: Escolha) {
  const de = texto.slice(0, inicio).lastIndexOf('\n') + 1;
  const proxima = texto.indexOf('\n', inicio);
  const ate = proxima === -1 ? texto.length : proxima;
  return { de, ate, prefixo: comecoNoLeaf(texto.slice(de, ate)) };
}

/** Troca o sinal do começo da linha ("" para texto comum), e o cursor fica no mesmo lugar do texto. */
const comecarCom = (sinal: string) => (escolha: Escolha): Escolha => {
  const { de, prefixo } = linhaDe(escolha);
  const conteudo = de + prefixo.length;
  const cursor = de + sinal.length + Math.max(0, escolha.inicio - conteudo);
  return { texto: escolha.texto.slice(0, de) + sinal + escolha.texto.slice(conteudo), inicio: cursor, fim: cursor };
};

/** Põe o bloco entre os dois textos, separado deles por uma linha em branco. O `cursor` é contado do começo do bloco. */
function entre(antes: string, bloco: string, depois: string, cursor: number): Escolha {
  if (antes && !/^\n$|\n\n$/.test(antes)) antes += '\n';
  if (!/^\n(\n|$)/.test(depois)) depois = '\n' + depois;
  const onde = antes.length + cursor;
  return { texto: antes + bloco + depois, inicio: onde, fim: onde };
}

/** Põe um bloco no lugar da linha vazia ou depois da linha escrita. */
const porBloco = (bloco: string, cursor: number) => (escolha: Escolha): Escolha => {
  const { texto } = escolha;
  const { de, ate, prefixo } = linhaDe(escolha);
  const vazia = texto.slice(de + prefixo.length, ate).trim() === '';
  return entre(vazia ? texto.slice(0, de) : texto.slice(0, ate) + '\n', bloco, texto.slice(ate), cursor);
};

/** Põe a linha dentro de uma caixa de destaque; se ela já abre uma caixa, só troca o tipo. */
const emCaixa = (palavra: string) => (escolha: Escolha): Escolha => {
  const { texto, inicio } = escolha;
  const { de, ate, prefixo } = linhaDe(escolha);
  const atual = COMECO_DA_CAIXA.exec(texto.slice(de, ate));
  if (atual) {
    const onde = de + '> [!'.length;
    const cursor = inicio + palavra.length - atual[1].length;
    return { texto: texto.slice(0, onde) + palavra + texto.slice(onde + atual[1].length), inicio: cursor, fim: cursor };
  }
  const conteudo = de + prefixo.length;
  const comeco = `> [!${palavra}]\n> `;
  return entre(texto.slice(0, de), comeco + texto.slice(conteudo, ate), texto.slice(ate), comeco.length + Math.max(0, inicio - conteudo));
};

/** A nota de rodapé colada à palavra: o espaço que o "/" pediu antes dele sai. */
const porNota = ({ texto, inicio }: Escolha): Escolha => {
  const onde = /\S $/.test(texto.slice(0, inicio)) ? inicio - 1 : inicio;
  return porNotaDeRodape({ texto: texto.slice(0, onde) + texto.slice(inicio), inicio: onde, fim: onde });
};

/** Põe o sinal no cursor. */
const porSinal = (sinal: string) => ({ texto, inicio }: Escolha): Escolha => {
  const cursor = inicio + sinal.length;
  return { texto: texto.slice(0, inicio) + sinal + texto.slice(inicio), inicio: cursor, fim: cursor };
};

const TABELA_NOVA = escreverTabela({ colunas: [null, null], linhas: [['', ''], ['', '']] });
const DIVISORIA = '---';
const CERCA = '```';

export const ITENS_DO_MENU: ItemDoMenu[] = [
  { nome: 'Título 1', sinal: '#', palavras: 'cabeçalho', aplicar: comecarCom('# ') },
  { nome: 'Título 2', sinal: '##', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('## ') },
  { nome: 'Título 3', sinal: '###', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('### ') },
  { nome: 'Título 4', sinal: '####', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('#### ') },
  { nome: 'Título 5', sinal: '#####', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('##### ') },
  { nome: 'Título 6', sinal: '######', palavras: 'cabeçalho subtítulo', aplicar: comecarCom('###### ') },
  { nome: 'Texto comum', sinal: '', palavras: 'parágrafo normal', aplicar: comecarCom('') },
  { nome: 'Lista', sinal: '-', palavras: 'bolinha marcadores tópicos', aplicar: comecarCom('- ') },
  { nome: 'Lista numerada', sinal: '1.', palavras: 'números', aplicar: comecarCom('1. ') },
  { nome: 'Lista de tarefas', sinal: '- [ ]', palavras: 'caixinha afazeres', aplicar: comecarCom('- [ ] ') },
  { nome: 'Citação', sinal: '>', palavras: '', aplicar: comecarCom('> ') },
  ...CAIXAS.map(({ palavra, nome }) => ({ nome: `Caixa: ${nome}`, sinal: `> [!${palavra}]`, palavras: 'destaque aviso', aplicar: emCaixa(palavra) })),
  { nome: 'Nota de rodapé', sinal: '[^1]', palavras: 'referência', aplicar: porNota },
  { nome: 'Tabela', sinal: '| |', palavras: 'linhas colunas', aplicar: porBloco(TABELA_NOVA, 0) },
  { nome: 'Bloco de código', sinal: CERCA, palavras: '', aplicar: porBloco(`${CERCA}\n\n${CERCA}`, CERCA.length + 1) },
  { nome: 'Linha divisória', sinal: DIVISORIA, palavras: 'separador', aplicar: porBloco(DIVISORIA, DIVISORIA.length + 1) },
  { nome: 'Emoji', sinal: ':', palavras: 'carinha figura símbolo', aplicar: porSinal(':'), abreLista: true }
];

/** Os itens em que alguma palavra começa pelo que se escreveu depois do "/", sem ligar para acento nem maiúscula. */
export function itensDoMenu(busca: string): ItemDoMenu[] {
  const procurado = semAcento(busca);
  return ITENS_DO_MENU.filter(({ nome, palavras }) => semAcento(`${nome} ${palavras}`).split(' ').some(p => p.startsWith(procurado)));
}
