// As teclas e os botões do editor, com o que só o Leaf conhece (leituraDoLeaf.ts). Cada função daqui chama a regra do SEMPER de
// mesmo nome, com o texto escrito de um jeito que ela entenda, e traz o resultado de volta para o texto de verdade.
import {
  apagar, continuarLista, diferenca, escreverComMarca, linhaDaPosicao, linhasAoVivo, marcarNoCursor, ondeEscrever, soEscondido, type MarcaPendente
} from './aoVivo';
import { alternarBlocoDeCodigo, alternarInicioDeLinha, alternarMarca, type Escolha, type InicioDeLinha, type MarcaDoBotao } from './formatacao';
import { comecoNoLeaf, comoOSemperLe, lerTexto, LITERAL, type LinhaDoLeaf } from './leituraDoLeaf';

/** Os destaques que os botões do Leaf põem e tiram. */
export type MarcaDoLeaf = MarcaDoBotao | 'tachado' | 'realce';
export type MarcaPendenteNoLeaf = Omit<MarcaPendente, 'marca'> & { marca: MarcaDoLeaf };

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
  }

  const semelhante = comoOSemperLe(texto);
  const lidas = linhasAoVivo(semelhante);
  // O Delete no fim da linha traz a de baixo sem o começo dela, também quando só o Leaf o conhece.
  const seguinte = linhas.at(n + 1);
  if (seguinte) lidas[n + 1] = { ...lidas[n + 1], prefixo: seguinte.prefixo };
  const resultado = apagar(lidas, { texto: semelhante, inicio, fim }, paraTras);
  if (!resultado) return null;
  const tirado = diferenca(semelhante, resultado.texto);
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

const LENTE: Record<MarcaDoLeaf, Lente> = {
  negrito: comoEsta('negrito'),
  italico: comoEsta('italico'),
  codigo: comoEsta('codigo'),
  tachado: pelaDoNegrito('~'),
  realce: pelaDoNegrito('=')
};

/** O botão de uma marca com o cursor parado (`marcarNoCursor`). */
export function marcarNoCursorNoLeaf(texto: string, posicao: number, marca: MarcaDoLeaf): { troca: Escolha } | { pendente: MarcaPendenteNoLeaf } {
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
