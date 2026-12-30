// As teclas e os botões do editor, com o que só o Leaf conhece (leituraDoLeaf.ts). Cada função daqui chama a regra do SEMPER de
// mesmo nome, com o texto escrito de um jeito que ela entenda, e traz o resultado de volta para o texto de verdade.
import {
  apagar, continuarLista, diferenca, escreverComMarca, linhaDaPosicao, linhasAoVivo, marcarNoCursor, ondeEscrever, soEscondido, type MarcaPendente
} from './aoVivo';
import { comEtiqueta, ehEtiqueta, NO_HTML, type Etiqueta } from './etiquetas';
import { alternarBlocoDeCodigo, alternarInicioDeLinha, alternarMarca, type Escolha, type InicioDeLinha, type Intervalo, type MarcaDoBotao } from './formatacao';
import { comecoNoLeaf, comoOSemperLe, lerTexto, LITERAL, type LinhaDoLeaf } from './leituraDoLeaf';

/** Os destaques que os botões do Leaf põem e tiram. */
type MarcaComSinal = MarcaDoBotao | 'tachado' | 'realce';
export type MarcaDoLeaf = MarcaComSinal | Etiqueta;
export type MarcaPendenteNoLeaf = Omit<MarcaPendente, 'marca'> & { marca: MarcaComSinal };

/** Se o começo da linha some da tela (o número da lista numerada, não). */
const comecoEscondido = (l: LinhaDoLeaf) => l.prefixo > 0 && l.tipo !== 'numerada';
const conteudoDe = (l: LinhaDoLeaf) => l.inicio + l.prefixo;

/** Onde o cursor vale: antes ou dentro do começo escondido da linha, é como no começo do texto dela. */
export function posicaoNoLeaf(linhas: LinhaDoLeaf[], posicao: number): number {
  const l = linhas[linhaDaPosicao(linhas, posicao)];
  return comecoEscondido(l) ? Math.max(posicao, conteudoDe(l)) : posicao;
}

const semTrecho = (texto: string, inicio: number, fim: number): Escolha => ({ texto: texto.slice(0, inicio) + texto.slice(fim), inicio, fim: inicio });

/** Se de uma posição à outra não há nada que se veja. */
const nadaEntre = (linhas: LinhaDoLeaf[], de: number, ate: number) => de === ate || soEscondido(linhas, de, ate);

/** Depois de todos os sinais colados à posição, para trás ou para a frente: na tela, é o mesmo lugar. */
function pularSinais(l: LinhaDoLeaf, posicao: number, paraTras: boolean): number {
  for (;;) {
    const colado = l.simbolos.find(s => (paraTras ? s.fim : s.inicio) === posicao);
    if (!colado) return posicao;
    posicao = paraTras ? colado.inicio : colado.fim;
  }
}

/** Os sinais que, sem nada entre eles, saem também. */
const SINAIS_EM_VOLTA = ['**', '__', '~~', '==', '*', '_', '`'];
const ABRE_NO_FIM = /<(u|sup|sub)>$/;

/** Tira o trecho sem partir as etiquetas da linha: a que perderia o par fica, e as duas saem quando não sobra nada entre elas. */
function tirarComEtiquetas(texto: string, l: LinhaDoLeaf, { inicio, fim }: Intervalo): Escolha {
  const dentro = (t: Intervalo) => t.inicio >= inicio && t.fim <= fim;
  const semPar = l.etiquetas.filter(e => dentro(e.abre) !== dentro(e.fecha)).map(e => (dentro(e.abre) ? e.abre : e.fecha));
  let antes = texto.slice(0, inicio);
  let depois = semPar.sort((a, b) => a.inicio - b.inicio).map(t => texto.slice(t.inicio, t.fim)).join('') + texto.slice(fim);
  for (let saiu = false; ; saiu = true) {
    const nome = ABRE_NO_FIM.exec(antes)?.[1];
    const par = nome && depois.startsWith(`</${nome}>`)
      ? { abre: nome.length + 2, fecha: nome.length + 3 }
      : saiu && SINAIS_EM_VOLTA.filter(s => antes.endsWith(s) && depois.startsWith(s)).map(s => ({ abre: s.length, fecha: s.length }))[0];
    if (!par) return { texto: antes + depois, inicio: antes.length, fim: antes.length };
    antes = antes.slice(0, -par.abre);
    depois = depois.slice(par.fecha);
  }
}

/** O Backspace e o Delete (`apagar`). Uma chamada de nota sai inteira. */
export function apagarNoLeaf(linhas: LinhaDoLeaf[], escolha: Escolha, paraTras: boolean): Escolha | null {
  const { texto } = escolha;
  const n = linhaDaPosicao(linhas, escolha.inicio);
  const l = linhas[n];
  const conteudo = conteudoDe(l);
  const semNada = escolha.inicio === escolha.fim;
  if (!semNada && comecoEscondido(l) && escolha.fim <= conteudo) return null;   // só o começo escolhido: sai ele
  let inicio = posicaoNoLeaf(linhas, escolha.inicio);
  let fim = Math.max(inicio, escolha.fim);

  if (semNada && paraTras && l.prefixo > l.prefixoDoSemper && nadaEntre(linhas, conteudo, inicio) && inicio >= conteudo) {
    return semTrecho(texto, l.inicio + l.prefixoDoSemper, conteudo);
  }
  if (semNada) {
    const chamada = l.chamadas.find(c => (paraTras ? c.fim <= inicio && nadaEntre(linhas, c.fim, inicio) : c.inicio >= inicio && nadaEntre(linhas, inicio, c.inicio)));
    if (chamada) ({ inicio, fim } = chamada);
    else if (l.etiquetas.length) {
      inicio = fim = pularSinais(l, inicio, paraTras);
      // Só sinais até a ponta da linha: o apagar de sempre levaria um deles.
      if (paraTras && inicio === l.inicio) return inicio ? semTrecho(texto, inicio - 1, inicio) : escolha;
      if (!paraTras && inicio === l.fim && n === linhas.length - 1) return escolha;
    }
  }

  const semelhante = comoOSemperLe(texto);
  const lidas = linhasAoVivo(semelhante);
  // O Delete no fim da linha traz a de baixo sem o começo dela, também quando só o Leaf o conhece.
  const seguinte = linhas.at(n + 1);
  if (seguinte) lidas[n + 1] = { ...lidas[n + 1], prefixo: seguinte.prefixo };
  const resultado = apagar(lidas, { texto: semelhante, inicio, fim }, paraTras);
  if (!resultado) return null;
  const tirado = diferenca(semelhante, resultado.texto);
  if (l.etiquetas.length && tirado.fim <= l.fim) return tirarComEtiquetas(texto, l, tirado);
  return { ...resultado, texto: texto.slice(0, tirado.inicio) + texto.slice(tirado.fim) };
}

/** Onde entra o que se digita ou cola (`ondeEscrever`). */
export function ondeEscreverNoLeaf(linhas: LinhaDoLeaf[], texto: string, posicao: number, inserido: string): number {
  const semelhante = comoOSemperLe(texto);
  return ondeEscrever(linhasAoVivo(semelhante), semelhante, posicaoNoLeaf(linhas, posicao), inserido);
}

/** O que se digita ou cola por cima de um trecho escolhido numa linha (`escreverNoEscolhido`). */
export function escreverNoEscolhidoNoLeaf(linhas: LinhaDoLeaf[], escolha: Escolha, inserido: string): Escolha | null {
  if (inserido.includes('\n') || escolha.inicio >= escolha.fim) return null;
  const sem = apagarNoLeaf(linhas, escolha, true);
  if (!sem) return null;
  const onde = ondeEscreverNoLeaf(lerTexto(sem.texto), sem.texto, sem.inicio, inserido);
  const cursor = onde + inserido.length;
  return { texto: sem.texto.slice(0, onde) + inserido + sem.texto.slice(onde), inicio: cursor, fim: cursor };
}

/** O Enter (`continuarLista`): na primeira linha de uma caixa, a de baixo continua nela mesmo sem título. */
export const enterNoLeaf = (l: LinhaDoLeaf, escolha: Escolha): Escolha | null =>
  continuarLista(l.caixa?.comeca ? { ...l, prefixo: l.prefixoDoSemper } : l, escolha);

/** Como fazer as regras do negrito valerem para outra marca de dois sinais: o sinal dela vira "*", e os de verdade se escondem. */
interface Lente { marca: MarcaDoBotao; vai: (texto: string) => string; volta: (texto: string) => string }

const ESCONDIDOS: Record<string, string> = { '*': '\uFDD1', _: '\uFDD2' };
const DE_VOLTA = Object.fromEntries(Object.entries(ESCONDIDOS).map(([sinal, escondido]) => [escondido, sinal]));

const pelaDoNegrito = (sinal: string): Lente => ({
  marca: 'negrito',
  vai: texto => texto.replace(new RegExp(`[*_${sinal}]`, 'g'), c => ESCONDIDOS[c] ?? '*'),
  volta: texto => texto.replace(/[*\uFDD1\uFDD2]/g, c => DE_VOLTA[c] ?? sinal)
});
const comoEsta = (marca: MarcaDoBotao): Lente => ({ marca, vai: t => t, volta: t => t });

const LENTE: Record<MarcaComSinal, Lente> = {
  negrito: comoEsta('negrito'),
  italico: comoEsta('italico'),
  codigo: comoEsta('codigo'),
  tachado: pelaDoNegrito('~'),
  realce: pelaDoNegrito('=')
};

/** O botão de uma marca com o cursor parado (`marcarNoCursor`). */
export function marcarNoCursorNoLeaf(texto: string, posicao: number, marca: MarcaDoLeaf): { troca: Escolha } | { pendente: MarcaPendenteNoLeaf } {
  if (ehEtiqueta(marca)) return { troca: etiquetaNoCursor(texto, posicao, marca) };
  const lente = LENTE[marca];
  const visto = lente.vai(texto);
  const r = marcarNoCursor(linhasAoVivo(visto), visto, posicao, lente.marca);
  if ('troca' in r) return { troca: { ...r.troca, texto: lente.volta(r.troca.texto) } };
  return { pendente: { ...r.pendente, marca } };
}

/** O que se digita com uma marca pendente (`escreverComMarca`). */
export function escreverComMarcaNoLeaf(texto: string, pendente: MarcaPendenteNoLeaf, inserido: string) {
  const { marca } = pendente;
  const lente = LENTE[marca];
  const visto = lente.vai(texto);
  const r = escreverComMarca(linhasAoVivo(visto), visto, { ...pendente, marca: lente.marca }, lente.vai(inserido));
  return {
    escolha: { ...r.escolha, texto: lente.volta(r.escolha.texto) },
    pendente: r.pendente && { ...r.pendente, marca }
  };
}

/** Troca o começo de algumas linhas (o que `trocar` devolve; null deixa como está), e a escolha anda junto com o texto. */
function trocarComecos({ texto, inicio, fim }: Escolha, trocar: (linha: string, n: number) => { tira: number; poe: string } | null): Escolha {
  let desde = 0;
  let andou = 0;
  let novoInicio = inicio;
  let novoFim = fim;
  const linhas = texto.split('\n').map((linha, n) => {
    const { tira, poe } = trocar(linha, n) ?? { tira: 0, poe: '' };
    const mover = (p: number) => desde + andou + (tira || poe ? Math.max(poe.length, p - desde - tira + poe.length) : p - desde);
    if (inicio >= desde && inicio <= desde + linha.length) novoInicio = mover(inicio);
    if (fim >= desde && fim <= desde + linha.length) novoFim = mover(fim);
    desde += linha.length + 1;
    andou += poe.length - tira;
    return poe + linha.slice(tira);
  });
  return { texto: linhas.join('\n'), inicio: novoInicio, fim: novoFim };
}

/** Se a linha de número n é tocada pela escolha. */
function linhasTocadas({ texto, inicio, fim }: Escolha) {
  const numero = (p: number) => texto.slice(0, p).split('\n').length - 1;
  const de = numero(inicio);
  const ate = numero(Math.max(inicio, fim - 1));
  return (n: number) => n >= de && n <= ate;
}

/** Um começo de linha que as regras do SEMPER pulam, no lugar dos que elas não conhecem. */
const COMECO_CONHECIDO = '- ';

/** Põe ou tira a marca do trecho escolhido (`alternarMarca`), sem nunca pôr os sinais antes do começo da linha. */
export function alternarMarcaNoLeaf(escolha: Escolha, marca: MarcaDoLeaf): Escolha {
  if (ehEtiqueta(marca)) return alternarEtiqueta(escolha, marca);
  const lente = LENTE[marca];
  const tocada = linhasTocadas(escolha);
  const comecos = new Map<number, string>();
  const conhecida = trocarComecos(escolha, (linha, n) => {
    const comeco = tocada(n) ? comecoNoLeaf(linha) : '';
    if (!comeco) return null;
    comecos.set(n, comeco);
    return { tira: comeco.length, poe: COMECO_CONHECIDO };
  });
  const r = alternarMarca({ ...conhecida, texto: lente.vai(conhecida.texto) }, lente.marca);
  return trocarComecos({ ...r, texto: lente.volta(r.texto) }, (_linha, n) => {
    const comeco = comecos.get(n);
    return comeco ? { tira: COMECO_CONHECIDO.length, poe: comeco } : null;
  });
}

/** O pedaço escolhido de uma linha, sem o começo dela, sem os espaços e sem os sinais das pontas. Null se não sobra nada. */
function pedacoDaLinha(texto: string, l: LinhaDoLeaf, { inicio, fim }: Intervalo): Intervalo | null {
  let de = Math.max(inicio, conteudoDe(l));
  let ate = Math.min(fim, l.fim);
  for (let mudou = !LITERAL.has(l.tipo); mudou && de < ate;) {
    const antes = ate - de;
    de = l.simbolos.find(s => s.inicio === de && s.fim <= ate)?.fim ?? de;
    ate = l.simbolos.find(s => s.fim === ate && s.inicio >= de)?.inicio ?? ate;
    const pedaco = texto.slice(de, ate);
    de += pedaco.length - pedaco.trimStart().length;
    ate -= pedaco.length - pedaco.trimEnd().length;
    mudou = ate - de !== antes;
  }
  return de < ate && !LITERAL.has(l.tipo) ? { inicio: de, fim: ate } : null;
}

/** Põe ou tira o sublinhado, o sobrescrito ou o subscrito, linha por linha. Só sai se todo o escolhido já o tem. */
function alternarEtiqueta(escolha: Escolha, marca: Etiqueta): Escolha {
  const { texto } = escolha;
  const pedacos = lerTexto(texto).flatMap(l => {
    const pedaco = pedacoDaLinha(texto, l, escolha);
    return pedaco ? [{ ...pedaco, comMarca: l.etiquetas.filter(e => e.marca === marca) }] : [];
  });
  const cobre = (p: (typeof pedacos)[number]) => p.comMarca.find(e => e.inicio <= p.inicio && p.fim <= e.fim);
  const tirar = pedacos.length > 0 && pedacos.every(cobre);
  let novo = '';
  let lido = 0;
  let inicio = escolha.inicio;
  let fim = escolha.fim;
  pedacos.forEach((p, i) => {
    const tocadas = p.comMarca.filter(e => e.abre.inicio < p.fim && p.inicio < e.fecha.fim);
    const de = Math.min(p.inicio, ...tocadas.map(e => e.abre.inicio));
    const ate = Math.max(p.fim, ...tocadas.map(e => e.fecha.fim));
    const sem = (a: number, b: number) => {
      const sinais = tocadas.flatMap(e => [e.abre, e.fecha]);
      return Array.from({ length: b - a }, (_x, k) => a + k).filter(k => !sinais.some(s => k >= s.inicio && k < s.fim)).map(k => texto[k]).join('');
    };
    novo += texto.slice(lido, de);
    const antes = tirar ? comEtiqueta(sem(de, p.inicio), marca) : '';
    const meio = tirar ? sem(p.inicio, p.fim) : comEtiqueta(sem(de, ate), marca);
    // O escolhido continua sendo o texto, sem as etiquetas que entraram em volta.
    const sinal = tirar ? 0 : NO_HTML[marca].length + '<>'.length;
    if (i === 0) inicio = novo.length + antes.length + sinal;
    fim = novo.length + antes.length + meio.length - (sinal && sinal + 1);
    novo += antes + meio + (tirar ? comEtiqueta(sem(p.fim, ate), marca) : '');
    lido = ate;
  });
  return { texto: novo + texto.slice(lido), inicio, fim };
}

const LETRAS_ANTES = /[\p{L}\p{N}]+$/u;
const LETRAS_DEPOIS = /^[\p{L}\p{N}]+/u;

/** O botão de uma etiqueta com o cursor parado: sai dela no fim do trecho, a tira no meio dele, ou a põe na palavra ou no que se digitar. */
function etiquetaNoCursor(texto: string, posicao: number, marca: Etiqueta): Escolha {
  const em = (novo: string, cursor: number): Escolha => ({ texto: novo, inicio: cursor, fim: cursor });
  const linhas = lerTexto(texto);
  const l = linhas[linhaDaPosicao(linhas, posicao)];
  if (LITERAL.has(l.tipo)) return em(texto, posicao);
  posicao = posicaoNoLeaf(linhas, posicao);
  const trecho = l.etiquetas.find(e => e.marca === marca && e.inicio <= posicao && posicao <= e.fim);
  if (trecho) {
    const { abre, fecha, inicio, fim } = trecho;
    if (posicao === fim && inicio < fim) return em(texto, fecha.fim);
    return em(texto.slice(0, abre.inicio) + texto.slice(inicio, fim) + texto.slice(fecha.fim), posicao - (inicio - abre.inicio));
  }
  const antes = LETRAS_ANTES.exec(texto.slice(l.inicio, posicao))?.[0] ?? '';
  const depois = LETRAS_DEPOIS.exec(texto.slice(posicao, l.fim))?.[0] ?? '';
  const [de, ate] = antes && depois ? [posicao - antes.length, posicao + depois.length] : [posicao, posicao];
  // O "x" só segura o lugar: sem texto, não haveria etiqueta.
  const [abre, fecha] = comEtiqueta('x', marca).split('x');
  return em(texto.slice(0, de) + abre + texto.slice(de, ate) + fecha + texto.slice(ate), posicao + abre.length);
}

/** Todos os destaques da linha, com a marca de cada um. O link não é destaque: fica. */
const destaquesDa = (l: LinhaDoLeaf): (Intervalo & { marca: MarcaDoLeaf })[] => [
  ...l.trechos.flatMap(({ inicio, fim, marcas }) => marcas.map(marca => ({ inicio, fim, marca }))),
  ...l.realces.map(r => ({ ...r, marca: 'realce' as const })),
  ...l.etiquetas
];

/** Tira os destaques do pedaço da linha, um a um. O pedaço é contado em letras à vista, que não mudam. */
function limparLinha(linha: string, de: number, ate: number): string {
  if (de >= ate) return linha;
  const ler = (texto: string) => {
    const [l] = lerTexto(texto);
    const aVista = Array.from({ length: texto.length }, (_x, p) => p).filter(p => !l.simbolos.some(s => p >= s.inicio && p < s.fim));
    const inicio = aVista[de];
    const fim = aVista[ate - 1] + 1;
    const destaques = destaquesDa(l).filter(t => t.inicio < fim && inicio < t.fim)
      .map(t => ({ marca: t.marca, inicio: Math.max(inicio, t.inicio), fim: Math.min(fim, t.fim) }));
    /** Quantas letras do pedaço ainda têm destaque, somadas por destaque. */
    const resta = destaques.reduce((n, t) => n + aVista.filter(p => p >= t.inicio && p < t.fim).length, 0);
    return { letras: aVista.map(p => texto[p]).join(''), destaques, resta, simbolos: l.simbolos };
  };
  // Cada volta tem de deixar menos destaque que a anterior: por isso acaba.
  for (let lida = ler(linha); ;) {
    const { letras, destaques, resta, simbolos } = lida;
    const melhor = destaques
      .flatMap(({ marca, inicio, fim }) => {
        // Se há um link entre a marca e o texto, a marca só sai com o link inteiro escolhido.
        const antes = simbolos.find(s => s.fim === inicio);
        const depois = simbolos.find(s => s.inicio === fim);
        const trechos = [{ inicio, fim }, ...(antes && depois ? [{ inicio: antes.inicio, fim: depois.fim }] : [])];
        return trechos.map(t => alternarMarcaNoLeaf({ texto: linha, ...t }, marca).texto);
      })
      .map(texto => ({ texto, lida: ler(texto) }))
      .find(t => t.lida.letras === letras && t.lida.resta < resta);
    if (!melhor) return linha;
    ({ texto: linha, lida } = melhor);
  }
}

/** Tira o negrito, o itálico e os outros destaques do trecho escolhido; sem trecho, da linha do cursor. Os títulos, as listas e os links ficam. */
export function limparFormatacao(escolha: Escolha): Escolha {
  const { texto } = escolha;
  const linhas = lerTexto(texto);
  const semNada = escolha.inicio === escolha.fim;
  /** Quantas letras à vista há na linha antes da posição. */
  const letrasAte = (l: LinhaDoLeaf, p: number) => p - l.inicio - l.simbolos.reduce((n, s) => n + Math.max(0, Math.min(s.fim, p) - s.inicio), 0);
  let novo = '';
  let inicio = escolha.inicio;
  let fim = escolha.fim;
  linhas.forEach((l, i) => {
    if (i) novo += '\n';
    const [de, ate] = semNada ? [l.inicio, l.fim] : [Math.max(l.inicio, escolha.inicio), Math.min(l.fim, escolha.fim)];
    const tocada = escolha.inicio <= l.fim && escolha.fim >= l.inicio && !LITERAL.has(l.tipo);
    const antes = texto.slice(l.inicio, l.fim);
    const limpa = tocada && de <= ate ? limparLinha(antes, letrasAte(l, de), letrasAte(l, ate)) : antes;
    const [lida] = lerTexto(limpa);
    /** A mesma letra, na linha limpa. O fim do escolhido fica antes dos sinais escondidos. */
    const naLimpa = (p: number, antesDosSinais = false) => {
      if (!tocada) return p - l.inicio;
      const letras = letrasAte(l, p);
      let q = limpa.length;
      while (q > 0 && letrasAte(lida, q) > letras) q--;
      return antesDosSinais ? Math.max(pularSinais(lida, q, true), lida.prefixo) : q;
    };
    if (escolha.inicio >= l.inicio && escolha.inicio <= l.fim) inicio = novo.length + naLimpa(escolha.inicio);
    if (escolha.fim >= l.inicio && escolha.fim <= l.fim) fim = novo.length + naLimpa(escolha.fim, !semNada);
    novo += limpa;
  });
  return { texto: novo, inicio, fim };
}

/** O botão Código (`alternarCodigo`): num trecho de várias linhas, o bloco; numa só, o código em linha. */
export const alternarCodigoNoLeaf = (e: Escolha) =>
  e.texto.slice(e.inicio, e.fim).includes('\n') ? alternarBlocoDeCodigo(e) : alternarMarcaNoLeaf(e, 'codigo');

/** Os botões de começo de linha (`alternarInicioDeLinha`), que também tiram o título 4 a 6, a caixa e a nota. */
export function alternarInicioNoLeaf(escolha: Escolha, tipo: InicioDeLinha): Escolha {
  const tocada = linhasTocadas(escolha);
  const conhecida = trocarComecos(escolha, (linha, n) => {
    const comeco = tocada(n) ? comecoNoLeaf(linha) : '';
    if (comeco.startsWith('####')) return { tira: comeco.length, poe: '# ' };
    if (comeco.startsWith('> [!')) return { tira: comeco.length, poe: '> ' };
    return comeco.startsWith('[^') ? { tira: comeco.length, poe: '' } : null;
  });
  return alternarInicioDeLinha(conhecida, tipo);
}

/** Um lugar para a chamada em que ela não quebre um link nem caia dentro de um código: ali, ela vai para depois dele. */
function foraDoLiteral(l: LinhaDoLeaf, posicao: number): number {
  for (;;) {
    const literal = l.trechos.find(t => (t.link || t.marcas.includes('codigo')) && posicao >= t.inicio && posicao <= t.fim);
    if (!literal) return posicao;
    posicao = l.simbolos.find(s => s.inicio === literal.fim)?.fim ?? literal.fim + 1;
  }
}

/**
 * Põe a chamada de uma nota de rodapé nova no cursor (ou no fim do trecho escolhido) e o lugar do texto dela no fim do
 * documento, com o cursor lá. O número é o seguinte ao maior já usado.
 */
export function porNotaDeRodape(escolha: Escolha): Escolha {
  const { texto, fim } = escolha;
  const linhas = lerTexto(texto);
  const l = linhas[linhaDaPosicao(linhas, fim)];
  if (LITERAL.has(l.tipo) || l.nota) return escolha;
  const numeros = linhas.flatMap(({ nota, chamadas }) => [nota, ...chamadas.map(c => c.nome)]).map(Number).filter(Number.isSafeInteger);
  const nome = `[^${numeros.reduce((a, b) => Math.max(a, b), 0) + 1}]`;
  const onde = Math.min(foraDoLiteral(l, posicaoNoLeaf(linhas, fim)), l.fim);
  const comChamada = texto.slice(0, onde) + nome + texto.slice(onde);
  // As notas ficam juntas; a primeira se separa do texto por uma linha em branco.
  const depoisDeNota = !!linhas.filter(linha => linha.fim > linha.inicio).at(-1)?.nota;
  const quebras = /\n*$/.exec(comChamada)![0].length;
  const novo = comChamada + '\n'.repeat(Math.max(0, (depoisDeNota ? 1 : 2) - quebras)) + nome + ': ';
  return { texto: novo, inicio: novo.length, fim: novo.length };
}
