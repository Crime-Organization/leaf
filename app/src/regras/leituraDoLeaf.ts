// O que o Leaf lê a mais que o SEMPER (o grupo 2 da D11): marca-texto (==assim==), títulos de nível 4 a 6, caixas de destaque
// ("> [!NOTE]") e notas de rodapé ("[^1]" e "[^1]: "). As regras copiadas do SEMPER (aoVivo.ts e formatacao.ts)
// leem o texto primeiro, e aqui cada linha ganha o que falta.
import { escondidosDaLinha, linhasAoVivo, marcacoesAoVivo, type LinhaAoVivo, type Marcacao, type TipoDaLinha } from './aoVivo';
import { lerEtiquetas, type Etiqueta, type TrechoComEtiqueta } from './etiquetas';
import { comecoDaLinha, marcasNaLinha, pedacosDaLinha, type Intervalo, type Marca, type NivelTitulo } from './formatacao';

/** As cores de caixa que existem em estilo.css. */
export type EstiloDaCaixa = 'nota' | 'dica' | 'importante' | 'atencao' | 'cuidado';

/** As caixas que o menu oferece, com a palavra que vai no arquivo (a mesma do GitHub e do Obsidian). */
export const CAIXAS: { palavra: string; estilo: EstiloDaCaixa; nome: string }[] = [
  { palavra: 'NOTE', estilo: 'nota', nome: 'Nota' },
  { palavra: 'TIP', estilo: 'dica', nome: 'Dica' },
  { palavra: 'IMPORTANT', estilo: 'importante', nome: 'Importante' },
  { palavra: 'WARNING', estilo: 'atencao', nome: 'Atenção' },
  { palavra: 'CAUTION', estilo: 'cuidado', nome: 'Cuidado' }
];

/** Outras palavras que o Obsidian usa, com a cor mais próxima. As que não estão aqui ficam com a cor da nota. */
const ESTILO_DE_OUTRAS: Record<string, EstiloDaCaixa> = {
  SUCCESS: 'dica', CHECK: 'dica', DONE: 'dica', HINT: 'dica', DICA: 'dica',
  IMPORTANTE: 'importante',
  ATTENTION: 'atencao', 'ATENÇÃO': 'atencao', QUESTION: 'atencao',
  DANGER: 'cuidado', ERROR: 'cuidado', BUG: 'cuidado', FAILURE: 'cuidado', CUIDADO: 'cuidado'
};

/** O começo de um título de nível 4 a 6. */
const TITULO_FUNDO = /^(#{4,6}) /;
/** O começo da primeira linha de uma caixa: "> [!NOTE] ". O "+" e o "-" (caixa que recolhe, no Obsidian) ficam no arquivo. */
export const COMECO_DA_CAIXA = /^> \[!([^\]\s]+)\][+-]?(?: |$)/;
/** O começo do texto de uma nota de rodapé: "[^1]: ". */
const COMECO_DA_NOTA = /^\[\^([^\]\s]+)\]: /;
/** A chamada de uma nota no meio do texto: "[^1]". */
const CHAMADA = /(?<!\\)\[\^([^\]\s]+)\](?!\()/g;
/** Os sinais do marca-texto: só dois seguidos, como o "~~". */
const DOIS_IGUAIS = /(?<!=)==(?!=)/g;
/** Uma comparação de letras soltas e números ("a==b==c"), que não é marca-texto. */
const COMPARACAO = /(?<![\p{L}\p{N}=])(?:\p{L}|\p{N}+)(?:==(?:\p{L}|\p{N}+))+(?![\p{L}\p{N}=])/gu;
/** Ocupa o lugar de um sinal que não interessa numa leitura. Não é letra, nem espaço, nem existe em texto de verdade. */
const INERTE = '\uFDD0';

/** Os tipos de linha em que nada vira formatação. */
export const LITERAL = new Set<TipoDaLinha>(['cerca', 'codigo', 'tabela', 'divisoria']);

export interface Chamada extends Intervalo { nome: string }
export interface CaixaNaLinha {
  estilo: EstiloDaCaixa;
  rotulo: string;
  comeca: boolean;
  acaba: boolean;
}

/** Uma linha como o SEMPER a lê, com o que só o Leaf conhece. */
export interface LinhaDoLeaf extends LinhaAoVivo {
  realces: Intervalo[];
  etiquetas: TrechoComEtiqueta[];
  chamadas: Chamada[];
  /** O nome da nota de rodapé que a linha escreve. */
  nota?: string;
  caixa?: CaixaNaLinha;
  /** O começo de linha que o SEMPER vê: menor que `prefixo` nos títulos 4 a 6, na primeira linha da caixa e na nota. */
  prefixoDoSemper: number;
}

/** O começo de linha ("#### ", "> [!NOTE] ", "[^1]: "…), contando os que só o Leaf conhece. */
export function comecoNoLeaf(linha: string): string {
  for (const comeco of [TITULO_FUNDO, COMECO_DA_CAIXA, COMECO_DA_NOTA]) {
    const m = comeco.exec(linha);
    if (m) return m[0];
  }
  return comecoDaLinha(linha);
}

/** O texto com "~~" no lugar dos "==" do marca-texto. */
const iguaisComoTis = (texto: string) => texto.replace(COMPARACAO, conta => conta.replace(/=/g, INERTE)).replace(DOIS_IGUAIS, '~~');

/** Os trechos com marca-texto e os sinais deles. É a leitura do tachado do SEMPER, com "==" no lugar de "~~". */
function lerRealces(linha: string): { simbolos: Intervalo[]; realces: Intervalo[] } {
  if (!linha.includes('==')) return { simbolos: [], realces: [] };
  const { simbolos, trechos } = marcasNaLinha(iguaisComoTis(linha.replace(/~/g, INERTE)));
  return {
    simbolos: simbolos.filter(s => linha.slice(s.inicio, s.fim) === '=='),
    realces: trechos.filter(t => t.marcas.includes('tachado')).map(({ inicio, fim }) => ({ inicio, fim }))
  };
}

const seCruzam = (a: Intervalo, b: Intervalo) => a.inicio < b.fim && b.inicio < a.fim;

/** As chamadas de nota da linha, menos as que estão num código ou num sinal. */
function lerChamadas(linha: string, desde: number, l: LinhaAoVivo): Chamada[] {
  if (!linha.includes('[^')) return [];
  const literais = [...l.simbolos, ...l.trechos.filter(t => t.marcas.includes('codigo'))];
  return [...linha.matchAll(CHAMADA)]
    .map(m => ({ inicio: l.inicio + m.index, fim: l.inicio + m.index + m[0].length, nome: m[1] }))
    .filter(c => c.inicio >= l.inicio + desde && !literais.some(s => seCruzam(s, c)));
}

function lerCaixa(palavraEscrita: string) {
  const palavra = palavraEscrita.toUpperCase();
  const conhecida = CAIXAS.find(c => c.palavra === palavra);
  return {
    estilo: conhecida?.estilo ?? ESTILO_DE_OUTRAS[palavra] ?? 'nota',
    rotulo: conhecida?.nome ?? palavra.charAt(0) + palavra.slice(1).toLowerCase()
  };
}

/** O que muda no começo da linha, para cada começo que só o Leaf conhece. */
function comecoDoLeaf(linha: string, l: LinhaAoVivo): Partial<LinhaDoLeaf> {
  if (l.tipo !== 'texto') return {};
  const titulo = TITULO_FUNDO.exec(linha);
  // O tipo do SEMPER só vai até o nível 3; as regras dele só usam o número para o nome da classe e a leitura.
  if (titulo) return { tipo: 'titulo', nivel: titulo[1].length as NivelTitulo, prefixo: titulo[0].length };
  const nota = COMECO_DA_NOTA.exec(linha);
  return nota ? { nota: nota[1], prefixo: nota[0].length } : {};
}

/** O texto em linhas, como o Leaf as mostra. */
export function lerTexto(texto: string): LinhaDoLeaf[] {
  let caixa: ReturnType<typeof lerCaixa> | null = null;
  const doSemper = linhasAoVivo(texto);
  return doSemper.map((l, i) => {
    const linha = texto.slice(l.inicio, l.fim);
    const lida: LinhaDoLeaf = { ...l, realces: [], etiquetas: [], chamadas: [], prefixoDoSemper: l.prefixo, ...comecoDoLeaf(linha, l) };

    const comeca = l.tipo === 'citacao' && doSemper[i - 1]?.tipo !== 'citacao';
    const abre = comeca ? COMECO_DA_CAIXA.exec(linha) : null;
    if (comeca || l.tipo !== 'citacao') caixa = abre && lerCaixa(abre[1]);
    if (caixa) lida.caixa = { ...caixa, comeca, acaba: doSemper[i + 1]?.tipo !== 'citacao' };
    if (abre) lida.prefixo = abre[0].length;

    if (LITERAL.has(l.tipo)) return lida;
    const desde = l.inicio + lida.prefixo;
    const { simbolos, realces } = lerRealces(texto.slice(desde, l.fim));
    const noTexto = (t: Intervalo): Intervalo => ({ inicio: t.inicio + desde, fim: t.fim + desde });
    const codigos = l.trechos.filter(t => t.marcas.includes('codigo')).map(({ inicio, fim }) => ({ inicio: inicio - desde, fim: fim - desde }));
    const etiquetas = lerEtiquetas(texto.slice(desde, l.fim), codigos);
    lida.etiquetas = etiquetas.map(e => ({ ...e, ...noTexto(e), abre: noTexto(e.abre), fecha: noTexto(e.fecha) }));
    const doLeaf = [...simbolos.map(noTexto), ...lida.etiquetas.flatMap(e => [e.abre, e.fecha])];
    if (doLeaf.length) lida.simbolos = [...l.simbolos, ...doLeaf].sort((a, b) => a.inicio - b.inicio);
    lida.realces = realces.map(noTexto);
    lida.chamadas = lerChamadas(linha, lida.prefixo, l);
    return lida;
  });
}

/** Tudo o que a linha tem e a pessoa não vê como letra: os sinais, o começo escondido e as chamadas de nota. */
export const escondidosNoLeaf = (l: LinhaDoLeaf): Intervalo[] => [
  ...escondidosDaLinha(l),
  ...l.chamadas,
  ...(l.nota ? [{ inicio: l.inicio, fim: l.inicio + l.prefixo }] : [])
];

/** O que o editor desenha a mais que o do SEMPER. */
export type MarcacaoDoLeaf =
  | Marcacao
  | { tipo: 'realce'; inicio: number; fim: number }
  | { tipo: 'etiqueta'; inicio: number; fim: number; marca: Etiqueta }
  | { tipo: 'chamada'; inicio: number; fim: number; nome: string; dica: string }
  | { tipo: 'comecoDaNota'; inicio: number; fim: number; nome: string }
  | { tipo: 'comecoDaCaixa'; inicio: number; fim: number; estilo: EstiloDaCaixa; rotulo: string; semTitulo: boolean };

/** O que o editor mostra em cada linha: o que o SEMPER mostra e o que é só do Leaf. */
export function marcacoesDoLeaf(linhas: LinhaDoLeaf[], texto: string): MarcacaoDoLeaf[] {
  const dicas = new Map<string, string>();
  for (const l of linhas) {
    if (l.nota && !dicas.has(l.nota)) dicas.set(l.nota, pedacosNoLeaf(texto.slice(l.inicio + l.prefixo, l.fim)).map(p => p.texto).join(''));
  }
  return linhas.flatMap((l): MarcacaoDoLeaf[] => {
    const comeco = { inicio: l.inicio, fim: l.inicio + l.prefixo };
    const abreCaixa = l.caixa?.comeca ? l.caixa : null;
    const marcacoes: MarcacaoDoLeaf[] = marcacoesAoVivo([l]);
    if (abreCaixa) {
      const { estilo, rotulo } = abreCaixa;
      const escondido = marcacoes.findIndex(m => m.tipo === 'esconder' && m.inicio === comeco.inicio && m.fim === comeco.fim);
      marcacoes[escondido] = { tipo: 'comecoDaCaixa', ...comeco, estilo, rotulo, semTitulo: comeco.fim === l.fim };
    }
    if (l.caixa) {
      const { estilo, comeca, acaba } = l.caixa;
      marcacoes.push({ tipo: 'linha', inicio: l.inicio, classe: `caixa caixa-${estilo}${comeca ? ' caixa-comeca' : ''}${acaba ? ' caixa-acaba' : ''}` });
    }
    if (l.nota) marcacoes.push({ tipo: 'linha', inicio: l.inicio, classe: 'nota' }, { tipo: 'comecoDaNota', ...comeco, nome: l.nota });
    marcacoes.push(...l.realces.map((r): MarcacaoDoLeaf => ({ tipo: 'realce', ...r })));
    marcacoes.push(...l.etiquetas.map(({ inicio, fim, marca }): MarcacaoDoLeaf => ({ tipo: 'etiqueta', inicio, fim, marca })));
    marcacoes.push(...l.chamadas.map((c): MarcacaoDoLeaf => ({ tipo: 'chamada', ...c, dica: dicas.get(c.nome) ?? '' })));
    return marcacoes;
  });
}

/** Um pedaço de linha com os destaques dele, contando o marca-texto. */
export interface PedacoDoLeaf { texto: string; marcas: (Marca | 'realce' | Etiqueta)[]; link?: string }

/** Os pedaços de uma linha solta (a célula da tabela, a dica da nota), com o marca-texto e as etiquetas. */
export function pedacosNoLeaf(linha: string): PedacoDoLeaf[] {
  const { simbolos, realces } = lerRealces(linha);
  const doSemper = marcasNaLinha(linha);
  const etiquetas = lerEtiquetas(linha, doSemper.trechos.filter(t => t.marcas.includes('codigo')));
  if (!simbolos.length && !etiquetas.length) return pedacosDaLinha(linha);
  const sinais = [...doSemper.simbolos, ...simbolos, ...etiquetas.flatMap(e => [e.abre, e.fecha])];
  const cortes = [...new Set([0, linha.length, ...[...sinais, ...doSemper.trechos, ...realces].flatMap(t => [t.inicio, t.fim])])].sort((a, b) => a - b);
  const dentro = (de: number) => (t: Intervalo) => t.inicio <= de && de < t.fim;
  return cortes.slice(0, -1).flatMap((de, i) => {
    if (sinais.some(dentro(de))) return [];
    const trecho = doSemper.trechos.find(dentro(de));
    const marcas: PedacoDoLeaf['marcas'] = [
      ...(trecho?.marcas ?? []), ...(realces.some(dentro(de)) ? ['realce' as const] : []), ...etiquetas.filter(dentro(de)).map(e => e.marca)
    ];
    return [{ texto: linha.slice(de, cortes[i + 1]), marcas, ...(trecho?.link && { link: trecho.link }) }];
  });
}

/** Onde se escreve o texto da nota com esse nome, ou null. */
export function lugarDaNota(linhas: LinhaDoLeaf[], nome: string): number | null {
  const l = linhas.find(linha => linha.nota === nome);
  return l ? l.inicio + l.prefixo : null;
}

/** Logo depois da primeira chamada da nota no texto, ou null. */
export const lugarDaChamada = (linhas: LinhaDoLeaf[], nome: string): number | null =>
  linhas.flatMap(l => l.chamadas).find(c => c.nome === nome)?.fim ?? null;

/**
 * O mesmo texto, letra por letra do mesmo tamanho, escrito só com o que as regras do SEMPER conhecem: "==" vira "~~", e o
 * começo do título 4 a 6 vira um número de lista ("#### " → "111. "). As teclas passam por elas com ele, e as posições valem nos dois.
 */
export const comoOSemperLe = (texto: string) =>
  iguaisComoTis(texto.replace(/^#{4,6}(?= )/gm, sinal => '1'.repeat(sinal.length - 1) + '.'));
