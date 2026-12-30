// A tabela desenhada no texto, com as células editáveis no lugar. O texto continua sendo a tabela em Markdown: cada letra
// escrita numa célula troca o trecho dela no documento (regras/tabela.ts). Fora do foco, a célula mostra a formatação; em
// foco, mostra o que está escrito, com os sinais.
import { redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { EditorView, WidgetType } from '@codemirror/view';
import { diferenca } from '../regras/aoVivo';
import { alternarMarcaNoLeaf, limparFormatacao, type MarcaDoLeaf } from '../regras/escritaNoLeaf';
import type { Alinhamento, Escolha } from '../regras/formatacao';
import { pedacosNoLeaf } from '../regras/leituraDoLeaf';
import {
  alinharColuna, escreverTabela, lerTabela, moverColuna, moverLinha, mudarCelula, porColuna, porLinha, textoDaCelula, tirarColuna, tirarLinha, type Tabela
} from '../regras/tabela';
import { abrirLinkDoClique, atributosDoLink, classesDoDestaque } from './destaques';

/** O evento de quem escreve na tabela: "input.type" no começo faz o Ctrl+Z juntar as letras seguidas. */
export const ESCRITA_NA_TABELA = 'input.type.tabela';
const CLASSE_DA_CELULA = 'tabela-celula';

/** O texto em Markdown que cada tabela na tela está mostrando. */
const textoDe = new WeakMap<HTMLElement, string>();

const tabelaDe = (dom: HTMLElement) => lerTabela(textoDe.get(dom)!)!;
const celulasDe = (dom: HTMLElement) => Array.from(dom.querySelectorAll<HTMLElement>(`.${CLASSE_DA_CELULA}`));
const emFoco = (celula: Element) => celula.ownerDocument.activeElement === celula;

/** A linha e a coluna da célula. */
function lugarDe(dom: HTMLElement, celula: HTMLElement) {
  const { colunas } = tabelaDe(dom);
  const n = celulasDe(dom).indexOf(celula);
  return { linha: Math.floor(n / colunas.length), coluna: n % colunas.length };
}

/** Põe o cursor (ou o trecho escolhido) na célula, contado em letras. */
function escolherNaCelula(celula: HTMLElement, inicio: number, fim = inicio) {
  const no = celula.firstChild ?? celula;
  document.getSelection()?.setBaseAndExtent(no, inicio, no, fim);
}

/** Mostra a célula: em foco, o que está escrito; fora dele, com a formatação. */
function mostrar(celula: HTMLElement, valor: string) {
  if (emFoco(celula)) {
    // O espaço que a pessoa acabou de digitar no fim não está no Markdown, mas continua na tela.
    if (celula.childElementCount === 0 && textoDaCelula(celula.textContent ?? '') === valor) return;
    celula.textContent = valor;
    escolherNaCelula(celula, valor.length);
    return;
  }
  celula.replaceChildren(
    ...pedacosNoLeaf(valor).map(({ texto, marcas, link }) => {
      if (!marcas.length && !link) return document.createTextNode(texto);
      const trecho = document.createElement('span');
      trecho.className = classesDoDestaque(marcas, link);
      trecho.textContent = texto;
      if (link) for (const [nome, conteudo] of Object.entries(atributosDoLink(link))) trecho.setAttribute(nome, conteudo);
      return trecho;
    })
  );
}

const ALINHA = { esquerda: 'left', centro: 'center', direita: 'right' } as const;

/** Desenha a tabela. Com o mesmo número de linhas e colunas, reaproveita as células, e quem escreve não perde o cursor. */
function desenhar(dom: HTMLElement, texto: string) {
  const { colunas, linhas } = lerTabela(texto)!;
  const grade = dom.querySelector('table')!;
  const igual = grade.rows.length === linhas.length && grade.rows[0].cells.length === colunas.length;
  const focada = celulasDe(dom).findIndex(emFoco);
  textoDe.set(dom, texto);
  if (!igual) {
    grade.replaceChildren(
      ...linhas.map((linha, i) => {
        const tr = document.createElement('tr');
        tr.append(
          ...linha.map((_celula, k) => {
            const caixa = document.createElement(i === 0 ? 'th' : 'td');
            const celula = document.createElement('div');
            celula.className = CLASSE_DA_CELULA;
            celula.setAttribute('contenteditable', 'plaintext-only');
            celula.setAttribute('role', 'textbox');
            celula.setAttribute('aria-label', `${i === 0 ? 'Cabeçalho' : `Linha ${i}`}, coluna ${k + 1}`);
            caixa.append(celula);
            return caixa;
          })
        );
        return tr;
      })
    );
  }
  celulasDe(dom).forEach((celula, n) => {
    const coluna = n % colunas.length;
    celula.style.textAlign = ALINHA[colunas[coluna] ?? 'esquerda'];
    mostrar(celula, linhas[Math.floor(n / colunas.length)][coluna]);
  });
  if (!igual && focada >= 0) celulasDe(dom).at(Math.min(focada, linhas.length * colunas.length - 1))?.focus();
}

/** Troca a tabela no documento pela nova. */
function gravar(view: EditorView, dom: HTMLElement, nova: Tabela) {
  const de = view.posAtDOM(dom);
  const antes = textoDe.get(dom)!;
  const depois = escreverTabela(nova);
  if (antes === depois) return;
  const { inicio, fim, texto } = diferenca(antes, depois);
  view.dispatch({ changes: { from: de + inicio, to: de + fim, insert: texto }, userEvent: ESCRITA_NA_TABELA });
}

/** Leva o cursor à célula dada, no fim do que está escrito nela. */
function focar(dom: HTMLElement, linha: number, coluna: number) {
  const celula = celulasDe(dom)[linha * tabelaDe(dom).colunas.length + coluna];
  if (!celula) return;
  celula.focus();
  escolherNaCelula(celula, celula.firstChild?.textContent?.length ?? 0);
}

/** Tira a tabela do texto e devolve o cursor ao lugar dela. */
function tirarTabela(view: EditorView, dom: HTMLElement) {
  const de = view.posAtDOM(dom);
  view.dispatch({ changes: { from: de, to: de + textoDe.get(dom)!.length }, selection: { anchor: de }, userEvent: 'delete.tabela' });
  view.focus();
}

/** Sai da tabela para a linha de baixo ou a de cima, criando-a se a tabela está na ponta do texto. */
function sair(view: EditorView, dom: HTMLElement, paraBaixo: boolean) {
  const de = view.posAtDOM(dom);
  const ate = de + textoDe.get(dom)!.length;
  const naPonta = paraBaixo ? ate === view.state.doc.length : de === 0;
  const ponta = paraBaixo ? ate : de;
  view.dispatch({
    changes: naPonta ? { from: ponta, insert: '\n' } : undefined,
    selection: { anchor: paraBaixo ? ate + 1 : Math.max(0, de - 1) },
    scrollIntoView: true
  });
  view.focus();
}

/** Vai a outra célula da mesma tabela; passando da última linha, põe uma nova. */
function irPara(view: EditorView, dom: HTMLElement, linha: number, coluna: number) {
  const tabela = tabelaDe(dom);
  if (linha === tabela.linhas.length) gravar(view, dom, porLinha(tabela, linha - 1));
  focar(dom, linha, coluna);
}

/** Muda a linha ou a coluna de lugar, e o cursor vai com ela. */
function levarLinha(view: EditorView, dom: HTMLElement, linha: number, para: number, coluna: number) {
  const nova = moverLinha(tabelaDe(dom), linha, para);
  if (!nova) return;
  gravar(view, dom, nova);
  focar(dom, para, coluna);
}
function levarColuna(view: EditorView, dom: HTMLElement, coluna: number, para: number, linha: number) {
  const nova = moverColuna(tabelaDe(dom), coluna, para);
  if (!nova) return;
  gravar(view, dom, nova);
  focar(dom, linha, para);
}

type Tecla = (view: EditorView, dom: HTMLElement, linha: number, coluna: number) => void;

/** O que cada tecla faz dentro de uma célula. As outras são as do navegador. */
const TECLAS: Record<string, Tecla> = {
  Tab: (view, dom, linha, coluna) =>
    coluna + 1 < tabelaDe(dom).colunas.length ? focar(dom, linha, coluna + 1) : irPara(view, dom, linha + 1, 0),
  'Shift-Tab': (view, dom, linha, coluna) => {
    if (coluna > 0) focar(dom, linha, coluna - 1);
    else if (linha > 0) focar(dom, linha - 1, tabelaDe(dom).colunas.length - 1);
    else sair(view, dom, false);
  },
  Enter: (view, dom, linha, coluna) => irPara(view, dom, linha + 1, coluna),
  ArrowDown: (view, dom, linha, coluna) =>
    linha + 1 < tabelaDe(dom).linhas.length ? focar(dom, linha + 1, coluna) : sair(view, dom, true),
  ArrowUp: (view, dom, linha, coluna) => (linha > 0 ? focar(dom, linha - 1, coluna) : sair(view, dom, false)),
  Escape: (view, dom) => sair(view, dom, true),
  'Alt-ArrowUp': (view, dom, linha, coluna) => levarLinha(view, dom, linha, linha - 1, coluna),
  'Alt-ArrowDown': (view, dom, linha, coluna) => levarLinha(view, dom, linha, linha + 1, coluna),
  'Alt-ArrowLeft': (view, dom, linha, coluna) => levarColuna(view, dom, coluna, coluna - 1, linha),
  'Alt-ArrowRight': (view, dom, linha, coluna) => levarColuna(view, dom, coluna, coluna + 1, linha),
  'Mod-b': view => marcarNaCelula(view, 'negrito'),
  'Mod-i': view => marcarNaCelula(view, 'italico'),
  'Mod-e': view => marcarNaCelula(view, 'codigo'),
  'Mod-Shift-x': view => marcarNaCelula(view, 'tachado'),
  'Mod-Shift-h': view => marcarNaCelula(view, 'realce'),
  'Mod-u': view => marcarNaCelula(view, 'sublinhado'),
  'Mod-\\': view => aplicarNaCelula(view, limparFormatacao),
  // O do navegador sairia da célula e escolheria o documento inteiro.
  'Mod-a': view => { const celula = celulaEmFoco(view); if (celula) document.getSelection()?.selectAllChildren(celula); },
  'Mod-z': view => undo(view),
  'Mod-Shift-z': view => redo(view),
  'Mod-y': view => redo(view),
  'Mod-f': view => openSearchPanel(view)
};

const nomeDaTecla = (e: KeyboardEvent) =>
  `${e.ctrlKey || e.metaKey ? 'Mod-' : ''}${e.altKey ? 'Alt-' : ''}${e.shiftKey ? 'Shift-' : ''}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;

const alinhar = (como: NonNullable<Alinhamento>, traco: string) => ({
  nome: `Alinhar ${{ esquerda: 'à esquerda', centro: 'no centro', direita: 'à direita' }[como]}`,
  como,
  desenho: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${traco}" /></svg>`,
  fazer: (view: EditorView, dom: HTMLElement, linha: number, coluna: number) => {
    gravar(view, dom, alinharColuna(tabelaDe(dom), coluna, como));
    focar(dom, linha, coluna);
  }
});

/** Os botões que aparecem embaixo da tabela enquanto se escreve nela. */
const BOTOES: { nome: string; fazer: Tecla; como?: Alinhamento; desenho?: string }[] = [
  { nome: '+ Linha', fazer: (view, dom, linha, coluna) => { gravar(view, dom, porLinha(tabelaDe(dom), linha)); focar(dom, linha + 1, coluna); } },
  { nome: '+ Coluna', fazer: (view, dom, linha, coluna) => { gravar(view, dom, porColuna(tabelaDe(dom), coluna)); focar(dom, linha, coluna + 1); } },
  alinhar('esquerda', 'M2.500 4h11M2.500 8h6M2.500 12h9'),
  alinhar('centro', 'M2.500 4h11M5 8h6M3.500 12h9'),
  alinhar('direita', 'M2.500 4h11M7.500 8h6M4.500 12h9'),
  { nome: 'Tirar linha', fazer: (view, dom, linha) => gravarOuTirar(view, dom, tirarLinha(tabelaDe(dom), linha)) },
  { nome: 'Tirar coluna', fazer: (view, dom, _linha, coluna) => gravarOuTirar(view, dom, tirarColuna(tabelaDe(dom), coluna)) },
  { nome: 'Tirar tabela', fazer: (view, dom) => tirarTabela(view, dom) }
];

function gravarOuTirar(view: EditorView, dom: HTMLElement, nova: Tabela | null) {
  if (nova) gravar(view, dom, nova);
  else tirarTabela(view, dom);
}

/** As duas direções em que se arrasta na tabela: as medidas e o que muda em cada uma. */
const DIRECOES = {
  linha: {
    nome: 'Arrastar a linha (Alt+↑ ou Alt+↓)', inicio: 'top', fim: 'bottom', meio: 'left', ponto: 'clientY', mover: moverLinha,
    caixas: (grade: HTMLTableElement): Element[] => Array.from(grade.rows)
  },
  coluna: {
    nome: 'Arrastar a coluna (Alt+← ou Alt+→)', inicio: 'left', fim: 'right', meio: 'top', ponto: 'clientX', mover: moverColuna,
    caixas: (grade: HTMLTableElement): Element[] => Array.from(grade.rows[0].cells)
  }
} as const;
const DESENHO_DA_ALCA = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6h10M3 10h10" /></svg>';

/** As alças que aparecem na borda da linha e da coluna sob o mouse, para arrastá-las. */
function porAlcas(view: EditorView, dom: HTMLElement, rolagem: HTMLElement) {
  const grade = rolagem.querySelector('table')!;
  const risco = document.createElement('div');
  risco.className = 'tabela-risco';
  risco.hidden = true;
  let arrastando = false;

  const alcas = Object.entries(DIRECOES).map(([direcao, { nome, inicio, fim, meio, ponto, mover, caixas }]) => {
    const alca = document.createElement('button');
    alca.type = 'button';
    alca.tabIndex = -1;   // pelo teclado, há os atalhos
    alca.className = `tabela-alca tabela-alca-${direcao}`;
    alca.innerHTML = DESENHO_DA_ALCA;
    alca.title = nome;
    alca.setAttribute('aria-label', nome);
    alca.hidden = true;
    let de = 0;
    let destino: number | null = null;
    /** A primeira que pode mudar de lugar: o cabeçalho fica. */
    const primeira = direcao === 'linha' ? 1 : 0;

    const mostrar = (numero: number) => {
      de = numero;
      alca.hidden = numero < primeira;
      const caixa = caixas(grade)[numero].getBoundingClientRect();
      const fora = dom.getBoundingClientRect();
      alca.style[inicio] = `${(caixa[inicio] + caixa[fim]) / 2 - fora[inicio]}px`;
      alca.style[meio] = `${grade.getBoundingClientRect()[meio] - fora[meio]}px`;
    };
    const soltar = (mudar: boolean) => {
      if (!arrastando) return;
      arrastando = false;
      risco.hidden = true;
      dom.classList.remove('arrastando');
      const para = destino;
      destino = null;
      const nova = mudar && para !== null ? mover(tabelaDe(dom), de, para) : null;
      if (nova) gravar(view, dom, nova);
      esconder();
    };
    alca.addEventListener('mousedown', e => e.preventDefault());   // o cursor fica na célula
    alca.addEventListener('pointerdown', e => {
      alca.setPointerCapture(e.pointerId);
      arrastando = true;
      dom.classList.add('arrastando');
    });
    alca.addEventListener('pointermove', e => {
      if (!alca.hasPointerCapture(e.pointerId)) return;
      const medidas = caixas(grade).map(c => c.getBoundingClientRect());
      const antesDe = medidas.findIndex((m, i) => i >= primeira && e[ponto] < (m[inicio] + m[fim]) / 2);
      const lugar = antesDe < 0 ? medidas.length : antesDe;
      destino = lugar > de ? lugar - 1 : lugar;
      const fora = dom.getBoundingClientRect();
      const toda = grade.getBoundingClientRect();
      const borda = (lugar < medidas.length ? medidas[lugar][inicio] : medidas[lugar - 1][fim]) - fora[inicio];
      Object.assign(risco.style, direcao === 'linha'
        ? { top: `${borda}px`, left: `${toda.left - fora.left}px`, width: `${toda.width}px`, height: '' }
        : { left: `${borda}px`, top: `${toda.top - fora.top}px`, height: `${toda.height}px`, width: '' });
      risco.hidden = false;
    });
    alca.addEventListener('pointerup', () => soltar(true));
    alca.addEventListener('lostpointercapture', () => soltar(false));
    return { alca, mostrar };
  });
  const esconder = () => { for (const { alca } of alcas) alca.hidden = true; };
  dom.append(...alcas.map(a => a.alca), risco);

  dom.addEventListener('mouseover', e => {
    const caixa = e.target instanceof Element ? e.target.closest<HTMLTableCellElement>('td, th') : null;
    if (arrastando || !caixa) return;
    const [daLinha, daColuna] = alcas;
    daLinha.mostrar((caixa.parentElement as HTMLTableRowElement).rowIndex);
    daColuna.mostrar(caixa.cellIndex);
  });
  dom.addEventListener('mouseleave', () => { if (!arrastando) esconder(); });
  rolagem.addEventListener('scroll', esconder);
  dom.addEventListener('keydown', () => { if (!arrastando) esconder(); });
}

/** A tabela como o CodeMirror a põe no lugar das linhas dela. */
export class TabelaAoVivo extends WidgetType {
  constructor(readonly texto: string) { super(); }
  eq(outra: TabelaAoVivo) { return outra.texto === this.texto; }
  updateDOM(dom: HTMLElement) {
    desenhar(dom, this.texto);
    return true;
  }
  ignoreEvent() { return true; }

  toDOM(view: EditorView) {
    const dom = document.createElement('div');
    dom.className = 'tabela';
    const rolagem = document.createElement('div');
    rolagem.className = 'tabela-rolagem';
    rolagem.append(document.createElement('table'));
    const botoes = document.createElement('div');
    botoes.className = 'tabela-botoes';
    botoes.setAttribute('role', 'toolbar');
    botoes.setAttribute('aria-label', 'Linhas e colunas da tabela');
    dom.append(rolagem, botoes);
    desenhar(dom, this.texto);

    const celulaDo = (evento: Event) =>
      evento.target instanceof Element ? evento.target.closest<HTMLElement>(`.${CLASSE_DA_CELULA}`) : null;
    /** A última célula em que se escreveu: é dela que os botões tratam. */
    let ultima: HTMLElement | null = null;

    const deAlinhar: { botao: HTMLElement; como: Alinhamento }[] = [];
    const marcarAlinhamento = (coluna: number) => {
      const { colunas } = tabelaDe(dom);
      for (const { botao, como } of deAlinhar) botao.setAttribute('aria-pressed', String(colunas[coluna] === como));
    };
    for (const { nome, fazer, como, desenho } of BOTOES) {
      const botao = document.createElement('button');
      botao.type = 'button';
      if (como && desenho) {
        botao.innerHTML = desenho;
        botao.title = nome;
        botao.setAttribute('aria-label', nome);
        deAlinhar.push({ botao, como });
      } else botao.textContent = nome;
      botao.addEventListener('mousedown', e => e.preventDefault());   // o cursor fica na célula
      botao.addEventListener('click', () => {
        const { linha, coluna } = ultima?.isConnected ? lugarDe(dom, ultima) : { linha: 0, coluna: 0 };
        fazer(view, dom, linha, coluna);
        if (como) marcarAlinhamento(coluna);
      });
      botoes.append(botao);
    }

    porAlcas(view, dom, rolagem);
    dom.addEventListener('mousedown', abrirLinkDoClique);
    dom.addEventListener('focusin', e => {
      const celula = celulaDo(e);
      if (!celula) return;
      ultima = celula;
      const { linha, coluna } = lugarDe(dom, celula);
      marcarAlinhamento(coluna);
      const valor = tabelaDe(dom).linhas[linha][coluna];
      // Sem formatação o texto já é o mesmo, e o cursor fica onde a pessoa clicou.
      if (celula.textContent !== valor || celula.childElementCount) mostrar(celula, valor);
    });
    dom.addEventListener('focusout', e => {
      const celula = celulaDo(e);
      if (!celula?.isConnected) return;
      const { linha, coluna } = lugarDe(dom, celula);
      // O foco só muda de dono depois deste evento.
      queueMicrotask(() => { if (celula.isConnected && !emFoco(celula)) mostrar(celula, tabelaDe(dom).linhas[linha][coluna]); });
    });
    dom.addEventListener('input', e => {
      const celula = celulaDo(e);
      if (!celula) return;
      const { linha, coluna } = lugarDe(dom, celula);
      gravar(view, dom, mudarCelula(tabelaDe(dom), linha, coluna, textoDaCelula(celula.textContent ?? '')));
    });
    dom.addEventListener('keydown', e => {
      const celula = celulaDo(e);
      const tecla = TECLAS[nomeDaTecla(e)];
      if (!celula || !tecla || e.isComposing) return;
      e.preventDefault();
      const { linha, coluna } = lugarDe(dom, celula);
      tecla(view, dom, linha, coluna);
    });
    return dom;
  }
}

/** A célula em que se está escrevendo, ou null. */
export function celulaEmFoco(view: EditorView): HTMLElement | null {
  const ativo = view.dom.ownerDocument.activeElement;
  return ativo instanceof HTMLElement && ativo.classList.contains(CLASSE_DA_CELULA) && view.dom.contains(ativo) ? ativo : null;
}

/** Põe ou tira o negrito, o itálico ou o código do trecho escolhido na célula. */
export const marcarNaCelula = (view: EditorView, marca: MarcaDoLeaf) => aplicarNaCelula(view, escolha => alternarMarcaNoLeaf(escolha, marca));

export function aplicarNaCelula(view: EditorView, regra: (escolha: Escolha) => Escolha) {
  const celula = celulaEmFoco(view);
  const escolhido = document.getSelection();
  if (!celula || !escolhido?.rangeCount || !celula.contains(escolhido.anchorNode)) return;
  const trecho = escolhido.getRangeAt(0);
  const ate = document.createRange();
  ate.setStart(celula, 0);
  ate.setEnd(trecho.startContainer, trecho.startOffset);
  const inicio = ate.toString().length;
  const escolha: Escolha = { texto: celula.textContent ?? '', inicio, fim: inicio + trecho.toString().length };
  const resultado = regra(escolha);
  celula.textContent = resultado.texto;
  escolherNaCelula(celula, resultado.inicio, resultado.fim);
  celula.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Entra na tabela que começa na posição dada, pela primeira linha ou pela última. Diz se ela está na tela. */
export function entrarNaTabela(view: EditorView, inicio: number, porCima: boolean): boolean {
  const dom = Array.from(view.contentDOM.querySelectorAll<HTMLElement>('.tabela')).find(t => view.posAtDOM(t) === inicio);
  if (!dom) return false;
  focar(dom, porCima ? 0 : tabelaDe(dom).linhas.length - 1, 0);
  return true;
}
