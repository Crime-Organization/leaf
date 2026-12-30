// Os blocos do texto: o que se recolhe (a seção de um título) e o que se arrasta (um parágrafo, um item, uma tabela inteira).
import type { TipoDaLinha } from './aoVivo';
import type { Intervalo } from './formatacao';
import { pedacosNoLeaf, type LinhaDoLeaf } from './leituraDoLeaf';

/** Um título do sumário. */
export interface TituloDoSumario {
  nivel: number;
  nome: string;
  /** Onde começa o texto dele. */
  lugar: number;
}

export const titulosDe = (linhas: LinhaDoLeaf[], texto: string): TituloDoSumario[] =>
  linhas.filter(l => l.tipo === 'titulo').map(l => ({
    nivel: l.nivel!,
    nome: pedacosNoLeaf(texto.slice(l.inicio + l.prefixo, l.fim)).map(p => p.texto).join('').trim(),
    lugar: l.inicio + l.prefixo
  }));

const vazia = (l: LinhaDoLeaf) => l.tipo === 'texto' && l.inicio === l.fim;

/** O que se recolhe embaixo do título da linha dada: até o próximo título do mesmo nível ou maior, sem as linhas vazias do fim. */
export function secaoDe(linhas: LinhaDoLeaf[], n: number): Intervalo | null {
  const { tipo, nivel, fim } = linhas[n];
  if (tipo !== 'titulo') return null;
  let ultima = linhas.findIndex((l, i) => i > n && l.tipo === 'titulo' && l.nivel! <= nivel!) - 1;
  if (ultima < 0) ultima = linhas.length - 1;
  while (ultima > n && vazia(linhas[ultima])) ultima--;
  return ultima > n ? { inicio: fim, fim: linhas[ultima].fim } : null;
}

/** Um bloco: a primeira e a última linha dele. */
export interface Bloco { de: number; ate: number }

/** Os tipos de linha que formam um bloco só com as vizinhas do mesmo tipo. */
const JUNTAM = new Set<TipoDaLinha>(['tabela', 'citacao', 'codigo']);
const LISTAS = new Set<TipoDaLinha>(['lista', 'tarefa', 'numerada']);

/** Os blocos do texto, na ordem. Um título com a seção recolhida leva a seção junto. */
export function blocosDe(linhas: LinhaDoLeaf[], recolhidos: Intervalo[] = []): Bloco[] {
  const blocos: Bloco[] = [];
  for (let de = 0; de < linhas.length; de++) {
    const { tipo, fim } = linhas[de];
    if (vazia(linhas[de])) continue;
    let ate = de;
    const recolhido = recolhidos.find(r => r.inicio === fim);
    if (recolhido) ate = linhas.findLastIndex(l => l.inicio <= recolhido.fim);
    else if (tipo === 'cerca') {
      while (linhas[ate + 1]?.tipo === 'codigo') ate++;
      if (linhas[ate + 1]?.tipo === 'cerca') ate++;
    } else if (JUNTAM.has(tipo)) while (linhas[ate + 1]?.tipo === tipo) ate++;
    blocos.push({ de, ate });
    de = ate;
  }
  return blocos;
}

const NUMERO = /^\d+/;

/**
 * Leva os blocos de "primeiro" a "ultimo" para antes do bloco "destino" (o número de blocos é o fim do texto). Entre eles e os
 * vizinhos ficam as linhas vazias que o Markdown pede, e as listas numeradas que mudaram são recontadas.
 * Devolve o texto novo e para onde foi cada lugar do texto de antes que está num bloco, ou null se nada muda.
 */
export function moverBlocos(texto: string, linhas: LinhaDoLeaf[], blocos: Bloco[], primeiro: number, ultimo: number, destino: number): { texto: string; lugarNovo: (p: number) => number } | null {
  if (primeiro < 0 || ultimo >= blocos.length || destino < 0 || destino > blocos.length || (destino >= primeiro && destino <= ultimo + 1)) return null;
  const escrita = (de: number, ate: number) => linhas.slice(de, ate).map(l => texto.slice(l.inicio, l.fim));
  const pecas = blocos.map(({ de, ate }, i) => ({
    linhas: escrita(de, ate + 1),
    tipo: linhas[de].tipo,
    inicio: linhas[de].inicio,
    fim: linhas[ate].fim,
    /** Quantas linhas vazias há antes. */
    vao: i ? de - blocos[i - 1].ate - 1 : de,
    movida: i >= primeiro && i <= ultimo
  }));
  type Peca = (typeof pecas)[number];
  const saindo = pecas.slice(primeiro, ultimo + 1);
  const antes = pecas.slice(0, primeiro).concat(pecas.slice(ultimo + 1));
  const onde = destino > ultimo ? destino - saindo.length : destino;

  const seguinte: Peca | undefined = pecas[ultimo + 1];
  // A lista que perde o primeiro item continua a começar do número dele.
  if (seguinte?.vao === 0 && seguinte.tipo === 'numerada' && saindo[0].tipo === 'numerada')
    seguinte.linhas[0] = seguinte.linhas[0].replace(NUMERO, NUMERO.exec(saindo[0].linhas[0])![0]);
  /** O que separava o que sai do vizinho dele. */
  const deAntes = primeiro ? saindo[0].vao : seguinte?.vao ?? 0;
  // O vão que se fecha é o maior dos dois; no começo do texto, o que já havia ali.
  if (seguinte) seguinte.vao = primeiro ? Math.max(saindo[0].vao, seguinte.vao) : saindo[0].vao;

  const acima: Peca | undefined = antes[onde - 1];
  const abaixo: Peca | undefined = antes[onde];
  const doLugar = abaixo?.vao ?? 0;
  // Nas pontas do texto, não há um vão entre dois blocos: vale o de antes.
  const vao = acima && abaixo ? doLugar : deAntes;
  const entre = (a: Peca, b: Peca) => {
    const emLista = (p?: Peca) => !!p && LISTAS.has(p.tipo);
    if (emLista(a) && emLista(b)) return emLista(acima) && emLista(abaixo) ? vao : 0;
    return a.tipo === 'texto' && b.tipo === 'texto' ? vao : Math.max(1, vao);
  };
  const [topo, pe] = [saindo[0], saindo[saindo.length - 1]];
  topo.vao = acima ? entre(acima, topo) : doLugar;
  if (abaixo) abaixo.vao = entre(pe, abaixo);

  const novas = antes.toSpliced(onde, 0, ...saindo);
  recontar(novas, [novas.indexOf(topo), seguinte ? novas.indexOf(seguinte) : -1]);
  const sobra = escrita(blocos[blocos.length - 1].ate + 1, linhas.length);
  const linhasDe = (p: Peca) => [...Array<string>(p.vao).fill(''), ...p.linhas];
  const novo = [...novas.flatMap(linhasDe), ...sobra].join('\n');
  if (novo === texto) return null;
  const lugarNovo = (p: number) => {
    const dona = novas.findIndex(({ inicio, fim }) => p >= inicio && p <= fim);
    if (dona < 0) return Math.min(p, novo.length);
    const acimaDela = novas.slice(0, dona).flatMap(linhasDe).concat(Array<string>(novas[dona].vao).fill(''));
    return Math.min(novo.length, acimaDela.reduce((n, l) => n + l.length + 1, 0) + p - novas[dona].inicio);
  };
  return { texto: novo, lugarNovo };
}

/** Reconta as listas numeradas em volta dos lugares que mudaram, a partir do menor número de cada uma. */
function recontar(pecas: { linhas: string[]; tipo: TipoDaLinha; vao: number }[], lugares: number[]) {
  const continua = (i: number) => pecas[i]?.tipo === 'numerada' && pecas[i - 1]?.tipo === 'numerada' && pecas[i].vao === 0;
  for (const lugar of lugares.flatMap(l => (l < 0 ? [] : [l - 1, l, l + 1]))) {
    if (pecas[lugar]?.tipo !== 'numerada') continue;
    let de = lugar;
    while (continua(de)) de--;
    let ate = lugar;
    while (continua(ate + 1)) ate++;
    const lista = pecas.slice(de, ate + 1);
    const menor = Math.min(...lista.map(p => Number(NUMERO.exec(p.linhas[0])![0])));
    lista.forEach((p, i) => { p.linhas[0] = p.linhas[0].replace(NUMERO, String(menor + i)); });
  }
}
