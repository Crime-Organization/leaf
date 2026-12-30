// Os blocos na tela: recolher a seção de um título e mudar um bloco de lugar, pela alça que aparece à esquerda dele ou pelo teclado.
import { codeFolding, foldEffect, foldKeymap, foldService, foldedRanges, unfoldEffect } from '@codemirror/language';
import { EditorState, type ChangeDesc, type Extension } from '@codemirror/state';
import { EditorView, keymap, ViewPlugin } from '@codemirror/view';
import { diferenca, linhaDaPosicao } from '../regras/aoVivo';
import { blocosDe, moverBlocos, secaoDe, type Bloco } from '../regras/blocos';
import type { Intervalo } from '../regras/formatacao';
import type { LinhaDoLeaf } from '../regras/leituraDoLeaf';

type LerLinhas = (state: EditorState) => LinhaDoLeaf[];
/** O evento de um bloco que muda de lugar. */
const MOVER = 'move.bloco';
/** A que distância da borda da área, arrastando, o texto começa a rolar, e quanto rola de cada vez. */
const BORDA_QUE_ROLA = 48;
const PASSO_DA_ROLAGEM = 14;

function recolhidosDe(state: EditorState): Intervalo[] {
  const recolhidos: Intervalo[] = [];
  foldedRanges(state).between(0, state.doc.length, (inicio, fim) => { recolhidos.push({ inicio, fim }); });
  return recolhidos;
}

/** Abre a seção recolhida, contando com o lugar em que a mudança a deixa. */
const abrirDepois = (mudancas: ChangeDesc, { inicio, fim }: Intervalo) =>
  unfoldEffect.of({ from: mudancas.mapPos(inicio, 1), to: mudancas.mapPos(fim, -1) });

function mover(view: EditorView, ler: LerLinhas, primeiro: number, ultimo: number, destino: number): boolean {
  const { state } = view;
  const linhas = ler(state);
  const recolhidos = recolhidosDe(state);
  const blocos = blocosDe(linhas, recolhidos);
  const antes = state.doc.toString();
  const movido = moverBlocos(antes, linhas, blocos, primeiro, ultimo, destino);
  if (!movido) return false;
  const { inicio, fim, texto } = diferenca(antes, movido.texto);
  const de = linhas[blocos[primeiro].de].inicio;
  const ate = linhas[blocos[ultimo].ate].fim;
  const { anchor, head } = state.selection.main;
  /** O mesmo ponto do que se moveu, no lugar novo. */
  const noLugarNovo = (p: number) => movido.lugarNovo(Math.min(Math.max(p, de), ate));
  const mudancas = state.changes({ from: inicio, to: fim, insert: texto });
  view.dispatch({
    changes: mudancas,
    selection: { anchor: noLugarNovo(anchor), head: noLugarNovo(head) },
    effects: [
      ...recolhidos.map(r => abrirDepois(mudancas, r)),
      ...recolhidos.map(r => foldEffect.of({ from: movido.lugarNovo(r.inicio), to: movido.lugarNovo(r.fim) }))
    ],
    scrollIntoView: true,
    userEvent: MOVER
  });
  return true;
}

/** Alt+↑ e Alt+↓: o bloco do cursor, ou os que o trecho escolhido toca, trocam de lugar com o vizinho. */
const moverComTeclado = (ler: LerLinhas, passo: -1 | 1) => (view: EditorView) => {
  const linhas = ler(view.state);
  const blocos = blocosDe(linhas, recolhidosDe(view.state));
  const { from, to } = view.state.selection.main;
  const [de, ate] = [linhaDaPosicao(linhas, from), linhaDaPosicao(linhas, to)];
  const primeiro = blocos.findIndex(b => b.ate >= de);
  const ultimo = blocos.findLastIndex(b => b.de <= ate);
  if (primeiro >= 0 && primeiro <= ultimo) mover(view, ler, primeiro, ultimo, passo < 0 ? primeiro - 1 : ultimo + 2);
  return true;
};

function botaoDaAlca(classe: string, desenho: string): HTMLButtonElement {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.tabIndex = -1;   // pelo teclado, há os atalhos
  botao.className = classe;
  botao.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${desenho}</svg>`;
  botao.addEventListener('mousedown', e => e.preventDefault());   // o cursor fica no texto
  return botao;
}
const nomear = (botao: HTMLElement, nome: string) => {
  botao.title = nome;
  botao.setAttribute('aria-label', nome);
};

const SETA = '<path d="M4.500 6.500L8 10l3.500-3.500" />';
const PONTOS = [4, 8, 12].flatMap(y => [6, 10].map(x => `<circle cx="${x}" cy="${y}" r="1.1" />`)).join('');

/** A alça à esquerda do bloco em que o mouse está: a setinha do título e os pontinhos de arrastar. */
class Alca {
  readonly dom = document.createElement('div');
  readonly seta = botaoDaAlca('alca-seta', SETA);
  readonly pontos = botaoDaAlca('alca-pontos', PONTOS);
  readonly risco = document.createElement('div');
  /** O bloco ao lado do qual ela está. */
  numero: number | null = null;
  /** Para onde vai o que se arrasta. */
  destino: number | null = null;
  arrastando = false;
  parar = new AbortController();

  constructor(readonly view: EditorView, readonly ler: LerLinhas) {
    this.dom.className = 'alca';
    this.risco.className = 'risco-do-destino';
    this.dom.hidden = this.risco.hidden = true;
    this.dom.append(this.seta, this.pontos);
    view.scrollDOM.append(this.dom, this.risco);
    nomear(this.pontos, 'Arrastar para mudar de lugar (Alt+↑ ou Alt+↓)');

    const { signal } = this.parar;
    view.dom.addEventListener('mousemove', e => { if (!this.arrastando) this.mostrar(e.clientY); }, { signal });
    view.dom.addEventListener('mouseleave', () => { if (!this.arrastando) this.esconder(); }, { signal });
    this.seta.addEventListener('click', () => this.recolherOuAbrir());
    this.pontos.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.pontos.setPointerCapture(e.pointerId);
      this.arrastando = true;
      view.dom.classList.add('arrastando-bloco');
    });
    this.pontos.addEventListener('pointermove', e => { if (this.arrastando) this.arrastar(e.clientY); });
    this.pontos.addEventListener('pointerup', () => this.soltar(true));
    this.pontos.addEventListener('pointercancel', () => this.soltar(false));
    document.addEventListener('keydown', e => {
      if (!this.arrastando || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      this.soltar(false);
    }, { signal, capture: true });
  }

  update({ docChanged, geometryChanged }: { docChanged: boolean; geometryChanged: boolean }) {
    if (docChanged || geometryChanged) this.esconder();
  }
  destroy() {
    this.parar.abort();
    this.dom.remove();
    this.risco.remove();
  }

  blocos = (): Bloco[] => blocosDe(this.ler(this.view.state), recolhidosDe(this.view.state));
  /** O alto e o pé do bloco na tela, contados do começo do texto. */
  medir({ de, ate }: Bloco) {
    const linhas = this.ler(this.view.state);
    return { alto: this.view.lineBlockAt(linhas[de].inicio).top, pe: this.view.lineBlockAt(linhas[ate].fim).bottom };
  }
  /** Quanto o começo do texto está abaixo do começo do editor, onde a alça é posta. */
  desvio = () => this.view.documentTop - this.view.scrollDOM.getBoundingClientRect().top;

  mostrar(y: number) {
    const altura = y - this.view.documentTop;
    const blocos = this.blocos();
    const numero = blocos.findIndex(b => {
      const { alto, pe } = this.medir(b);
      return altura >= alto && altura < pe;
    });
    if (numero < 0) {
      this.esconder();
      return;
    }
    const linhas = this.ler(this.view.state);
    const { de } = blocos[numero];
    const secao = secaoDe(linhas, de);
    const recolhida = recolhidosDe(this.view.state).some(r => r.inicio === linhas[de].fim);
    this.numero = numero;
    this.seta.hidden = !secao && !recolhida;
    this.seta.classList.toggle('fechada', recolhida);
    nomear(this.seta, recolhida ? 'Abrir a seção (Ctrl+Shift+])' : 'Recolher a seção (Ctrl+Shift+[)');
    // Na altura da primeira linha de letras; na tabela, que não tem uma, no alto dela.
    const letra = linhas[de].tipo === 'tabela' ? null : this.view.coordsAtPos(linhas[de].inicio + linhas[de].prefixo);
    const alto = letra ? (letra.top + letra.bottom) / 2 - this.view.documentTop : this.medir(blocos[numero]).alto;
    this.dom.style.top = `${alto + this.desvio()}px`;
    this.dom.hidden = false;
  }
  esconder() {
    this.numero = null;
    this.dom.hidden = this.risco.hidden = true;
  }

  recolherOuAbrir() {
    if (this.numero === null) return;
    const linhas = this.ler(this.view.state);
    const { de } = this.blocos()[this.numero];
    const recolhida = recolhidosDe(this.view.state).find(r => r.inicio === linhas[de].fim);
    const secao = recolhida ?? secaoDe(linhas, de);
    if (secao) this.view.dispatch({ effects: (recolhida ? unfoldEffect : foldEffect).of({ from: secao.inicio, to: secao.fim }) });
  }

  arrastar(y: number) {
    const area = this.view.dom.closest('.area');
    if (area) {
      const { top, bottom } = area.getBoundingClientRect();
      if (y < top + BORDA_QUE_ROLA) area.scrollTop -= PASSO_DA_ROLAGEM;
      if (y > bottom - BORDA_QUE_ROLA) area.scrollTop += PASSO_DA_ROLAGEM;
    }
    const altura = y - this.view.documentTop;
    const medidas = this.blocos().map(b => this.medir(b));
    const seguinte = medidas.findIndex(({ alto, pe }) => altura < (alto + pe) / 2);
    this.destino = seguinte < 0 ? medidas.length : seguinte;
    const [acima, abaixo] = [medidas[this.destino - 1], medidas[this.destino]];
    const lugar = acima && abaixo ? (acima.pe + abaixo.alto) / 2 : acima ? acima.pe : abaixo.alto;
    this.risco.style.top = `${lugar + this.desvio()}px`;
    this.risco.hidden = false;
  }
  soltar(mudar: boolean) {
    if (!this.arrastando) return;
    this.arrastando = false;
    this.view.dom.classList.remove('arrastando-bloco');
    const { numero, destino } = this;
    this.destino = null;
    this.esconder();
    if (mudar && numero !== null && destino !== null) mover(this.view, this.ler, numero, numero, destino);
    this.view.focus();
  }
}

const COMECO_DE_TITULO = /^#{1,6} /;

/**
 * Uma mudança pode deixar uma seção recolhida fora do lugar (ao desfazer uma troca, por exemplo), escondendo o que não é dela; e a
 * linha nova no fim de um título recolhido ficaria antes do que está escondido. Nos dois casos, ela se abre.
 */
const abrirAsPerdidas = EditorState.transactionExtender.of(tr => {
  if (!tr.docChanged || tr.isUserEvent(MOVER)) return null;
  const comLinhaNova = new Set<number>();
  tr.changes.iterChanges((de, _ate, _a, _b, texto) => { if (texto.lines > 1) comLinhaNova.add(de); });
  const perdidas = recolhidosDe(tr.startState).filter(r => {
    const [de, ate] = [tr.changes.mapPos(r.inicio, 1), tr.changes.mapPos(r.fim, -1)];
    const titulo = tr.newDoc.lineAt(de);
    return comLinhaNova.has(r.inicio) || de !== titulo.to || ate !== tr.newDoc.lineAt(ate).to || !COMECO_DE_TITULO.test(titulo.text);
  });
  return perdidas.length ? { effects: perdidas.map(r => abrirDepois(tr.changes, r)) } : null;
});

export const blocosAoVivo = (ler: LerLinhas): Extension => [
  keymap.of([
    { key: 'Alt-ArrowUp', run: moverComTeclado(ler, -1) },
    { key: 'Alt-ArrowDown', run: moverComTeclado(ler, 1) },
    ...foldKeymap
  ]),
  foldService.of((state, inicio) => {
    const linhas = ler(state);
    const secao = secaoDe(linhas, linhaDaPosicao(linhas, inicio));
    return secao && { from: secao.inicio, to: secao.fim };
  }),
  codeFolding({
    placeholderDOM: (_view, abrir) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'secao-recolhida';
      botao.textContent = '…';
      nomear(botao, 'Abrir a seção');
      botao.addEventListener('click', abrir);
      return botao;
    }
  }),
  abrirAsPerdidas,
  EditorView.atomicRanges.of(view => foldedRanges(view.state)),
  ViewPlugin.define(view => new Alca(view, ler))
];
