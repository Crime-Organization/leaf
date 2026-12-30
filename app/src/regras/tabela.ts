// As tabelas do Markdown: ler, escrever e mudar linhas e colunas. Só do Leaf (o SEMPER mostra a tabela como texto); quem
// diz onde há tabela e como as colunas se alinham continua sendo `lerBloco`, de `formatacao.ts`.
import { lerBloco, type Alinhamento } from './formatacao';

/** A tabela em células de texto. A primeira linha é o cabeçalho, e toda linha tem uma célula por coluna. */
export interface Tabela {
  colunas: Alinhamento[];
  linhas: string[][];
}

/** O "|" que separa as células ("\|" é uma barra dentro da célula), como em `formatacao.ts`. */
const SEPARA_CELULAS = /(?<!\\)\|/;
/** Onde fica a linha "|---|", que não é linha de dados. */
const LINHA_SEPARADORA = 1;
/** Como cada alinhamento se escreve na linha separadora. */
const SEPARADORA: Record<NonNullable<Alinhamento> | 'padrao', string> = {
  padrao: '---',
  esquerda: ':---',
  centro: ':---:',
  direita: '---:'
};

const celulas = (linha: string) =>
  linha.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(SEPARA_CELULAS).map(c => c.trim().replace(/\\\|/g, '|'));

/** O texto de uma célula cabe numa linha só: as quebras viram espaço. */
export const textoDaCelula = (texto: string) => texto.replace(/\s+/g, ' ').trim();

/** Lê a tabela que ocupa o texto inteiro dado, ou null se ele não é uma tabela. */
export function lerTabela(texto: string): Tabela | null {
  const linhas = texto.split('\n');
  const { bloco } = lerBloco(linhas, 0);
  if (bloco.tipo !== 'tabela') return null;
  const { colunas } = bloco;
  const lidas = linhas.filter((_linha, i) => i !== LINHA_SEPARADORA).map(celulas);
  return { colunas, linhas: lidas.map(linha => colunas.map((_coluna, k) => linha[k] ?? '')) };
}

/** Escreve a tabela em Markdown, com o "|" de dentro das células protegido. */
export function escreverTabela({ colunas, linhas }: Tabela): string {
  const escrever = (partes: string[]) => `| ${partes.join(' | ')} |`;
  const [cabecalho, ...dados] = linhas.map(linha => escrever(linha.map(c => textoDaCelula(c).replace(/\|/g, '\\|'))));
  return [cabecalho, escrever(colunas.map(c => SEPARADORA[c ?? 'padrao'])), ...dados].join('\n');
}

const inserirEm = <T>(lista: T[], onde: number, novo: T) => [...lista.slice(0, onde), novo, ...lista.slice(onde)];
const tirarDe = <T>(lista: T[], onde: number) => lista.filter((_item, i) => i !== onde);

export const mudarCelula = (t: Tabela, linha: number, coluna: number, texto: string): Tabela => ({
  ...t,
  linhas: t.linhas.map((l, i) => (i === linha ? l.map((c, k) => (k === coluna ? texto : c)) : l))
});

/** Põe uma linha vazia logo depois da linha dada. */
export const porLinha = (t: Tabela, linha: number): Tabela => ({ ...t, linhas: inserirEm(t.linhas, linha + 1, t.colunas.map(() => '')) });

/** Põe uma coluna vazia logo depois da coluna dada. */
export const porColuna = (t: Tabela, coluna: number): Tabela => ({
  colunas: inserirEm(t.colunas, coluna + 1, null),
  linhas: t.linhas.map(l => inserirEm(l, coluna + 1, ''))
});

const levarPara = <T>(lista: T[], de: number, para: number) => inserirEm(tirarDe(lista, de), para, lista[de]);

/** Leva uma linha para o lugar de outra. O cabeçalho não sai do lugar. Null quando nada muda. */
export const moverLinha = (t: Tabela, de: number, para: number): Tabela | null =>
  de === para || de < 1 || para < 1 || para >= t.linhas.length ? null : { ...t, linhas: levarPara(t.linhas, de, para) };

/** Leva uma coluna, com o alinhamento dela, para o lugar de outra. Null quando nada muda. */
export const moverColuna = (t: Tabela, de: number, para: number): Tabela | null =>
  de === para || para < 0 || para >= t.colunas.length
    ? null
    : { colunas: levarPara(t.colunas, de, para), linhas: t.linhas.map(l => levarPara(l, de, para)) };

/** Alinha a coluna. Pedir o alinhamento que ela já tem volta ao padrão. */
export const alinharColuna = (t: Tabela, coluna: number, como: NonNullable<Alinhamento>): Tabela => ({
  ...t,
  colunas: t.colunas.map((c, k) => (k !== coluna ? c : c === como ? null : como))
});

/** Tira uma linha (sem o cabeçalho, a seguinte passa a ser ele). Null quando não sobra tabela. */
export const tirarLinha = (t: Tabela, linha: number): Tabela | null =>
  t.linhas.length > 1 ? { ...t, linhas: tirarDe(t.linhas, linha) } : null;

/** Tira uma coluna. Null quando não sobra tabela. */
export const tirarColuna = (t: Tabela, coluna: number): Tabela | null =>
  t.colunas.length > 1 ? { colunas: tirarDe(t.colunas, coluna), linhas: t.linhas.map(l => tirarDe(l, coluna)) } : null;
