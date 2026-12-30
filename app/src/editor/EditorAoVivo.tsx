// O editor ao vivo do Leaf: o texto continua sendo Markdown puro; a regra (`regras/aoVivo.ts` e `regras/leituraDoLeaf.ts`) diz o que esconder,
// o que destacar e o que desenhar no lugar dos sinais, e aqui isso vira decoração do CodeMirror.
//
// OS SINAIS (pedido do dono, 24/12/2026) ficam escondidos. Dois cliques numa linha mostram todos os dela ("## ", "- [ ] ", "**"…),
// no próprio lugar, até o cursor sair da linha ou a pessoa apertar Esc. À vista, eles são texto comum: o cursor entra neles, e
// apagar ou escrever mexe no que se vê. Escondidos, as teclas seguem as regras do SEMPER, que não estragam a formatação.
//
// NO CELULAR (pedido do dono, 23/12/2026) basta tocar na linha. As teclas continuam seguindo as regras, então apagar e escrever ali
// não estraga a formatação.
import { Compartment, EditorState, StateEffect, StateField, Transaction, type Extension, type Range } from '@codemirror/state';
import { openSearchPanel } from '@codemirror/search';
import { Decoration, EditorView, keymap, showTooltip, WidgetType, type DecorationSet, type Tooltip } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, redo } from '@codemirror/commands';
import { useEffect, useRef } from 'react';
import {
  diferenca,
  formatacaoTirada,
  linhaDaPosicao,
  soEscondido,
  tomaOLugar,
  type LinhaAoVivo,
  type Marcacao,
  type Troca
} from '../regras/aoVivo';
import {
  alternarMarcaNoLeaf,
  apagarNoLeaf,
  enterNoLeaf,
  escreverComMarcaNoLeaf,
  escreverNoEscolhidoNoLeaf,
  marcarNoCursorNoLeaf,
  ondeEscreverNoLeaf,
  posicaoNoLeaf,
  type MarcaDoLeaf,
  type MarcaPendenteNoLeaf
} from '../regras/escritaNoLeaf';
import type { Escolha, Intervalo } from '../regras/formatacao';
import {
  lerTexto,
  lugarDaChamada,
  lugarDaNota,
  marcacoesDoLeaf,
  type EstiloDaCaixa,
  type LinhaDoLeaf,
  type MarcacaoDoLeaf
} from '../regras/leituraDoLeaf';
import { blocosAoVivo } from './blocosAoVivo';
import { colarFormatado } from './colarFormatado';
import { buscaNoTexto } from './busca';
import { ITENS_DA_BARRA, teclaDe, type ItemDaBarra } from './formatar';
import { abrirLinkDoClique, atributosDoLink, CLASSE, classesDoDestaque } from './destaques';
import { menuDoTexto } from './menuDoTexto';
import { escolherTudo, tituloJunto } from './tituloJunto';
import { aplicarNaCelula, celulaEmFoco, entrarNaTabela, ESCRITA_NA_TABELA, marcarNaCelula, TabelaAoVivo } from './tabelaAoVivo';

/** O prefixo das classes de cada tipo de linha. */
const CLASSE_DA_LINHA = 'ao-vivo-linha-';
/** O que o leitor de tela diz no lugar da bolinha. */
const LEITURA_DA_BOLINHA = 'Item da lista';
/** O "detail" do clique que não veio do mouse (o Espaço com a caixinha em foco). */
const CLIQUE_SEM_MOUSE = 0;

/** Um desenho sem texto que o leitor de tela lê pelo nome. */
function comNome(s: HTMLElement, nome: string) {
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', nome);
  return s;
}

/** A bolinha que toma o lugar do "- " da lista. */
class Bolinha extends WidgetType {
  eq() { return true; }
  toDOM() {
    const s = document.createElement('span');
    s.className = CLASSE + 'marcador';
    return comNome(s, LEITURA_DA_BOLINHA);
  }
}

/** O começo escondido do título ou da citação: não se vê, mas o leitor de tela diz o que a linha é. */
class Leitura extends WidgetType {
  constructor(readonly nome: string) { super(); }
  eq(outra: Leitura) { return outra.nome === this.nome; }
  toDOM() { return comNome(document.createElement('span'), this.nome); }
}

/** A linha que toma o lugar do "---". */
class Divisoria extends WidgetType {
  eq() { return true; }
  toDOM() {
    const s = document.createElement('span');
    s.className = CLASSE + 'divisoria-linha';
    s.setAttribute('role', 'separator');
    return s;
  }
}

/** A caixinha da lista de tarefas, que se marca com um clique: troca só o caractere entre os colchetes. */
class Caixinha extends WidgetType {
  constructor(readonly marcada: boolean, readonly troca: Troca, readonly nome: string) { super(); }
  eq(outra: Caixinha) {
    return outra.marcada === this.marcada && outra.troca.inicio === this.troca.inicio && outra.nome === this.nome;
  }
  toDOM(view: EditorView) {
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.checked = this.marcada;
    c.className = CLASSE + 'caixinha';
    c.setAttribute('aria-label', this.nome || 'Item da lista');
    const marcar = () => view.dispatch({ changes: { from: this.troca.inicio, to: this.troca.fim, insert: this.troca.texto }, userEvent: 'input.caixinha' });
    // O clique do mouse marca já ao apertar o botão, sem levar o cursor para a caixinha; o Ctrl+Z desmarca.
    c.addEventListener('mousedown', e => { e.preventDefault(); marcar(); });
    c.addEventListener('click', e => {
      e.preventDefault();
      if (e.detail === CLIQUE_SEM_MOUSE) marcar();
    });
    return c;
  }
  ignoreEvent() { return true; }
}

/** Leva o cursor para um lugar do texto, se ele existe. */
function irAte(view: EditorView, lugar: number | null) {
  if (lugar === null) return;
  view.dispatch({ selection: { anchor: lugar }, scrollIntoView: true });
  view.focus();
}

/** O número da nota de rodapé: no texto, leva à nota; na nota, volta ao texto. */
class NumeroDaNota extends WidgetType {
  constructor(readonly nome: string, readonly naNota: boolean, readonly dica = '') { super(); }
  eq(outro: NumeroDaNota) { return outro.nome === this.nome && outro.naNota === this.naNota && outro.dica === this.dica; }
  toDOM(view: EditorView) {
    const s = document.createElement('span');
    s.className = CLASSE + (this.naNota ? 'numero-da-nota' : 'chamada');
    s.setAttribute('role', this.naNota ? 'doc-backlink' : 'doc-noteref');
    s.setAttribute('aria-label', this.naNota ? `Nota de rodapé ${this.nome}, voltar ao texto` : `Nota de rodapé ${this.nome}`);
    s.title = this.naNota ? 'Voltar ao texto' : this.dica || 'Nota sem texto';
    s.textContent = this.nome;
    s.addEventListener('mousedown', e => {
      e.preventDefault();
      const { linhas } = view.state.field(aoVivo);
      irAte(view, this.naNota ? lugarDaChamada(linhas, this.nome) : lugarDaNota(linhas, this.nome));
    });
    return s;
  }
  ignoreEvent() { return true; }
}

/** O desenho de cada caixa de destaque, na mesma grade de 16 dos ícones. */
const DESENHO_DA_CAIXA: Record<EstiloDaCaixa, string> = {
  nota: 'M8 2.200a5.800 5.800 0 100 11.600 5.800 5.800 0 000-11.600M8 7.400v3.400M8 5.200v.1',
  dica: 'M6 11.500h4M6.500 13.800h3M6 11.500c0-1.500-2-2.300-2-5a4 4 0 018 0c0 2.700-2 3.500-2 5',
  importante: 'M2.500 3h11v8H8l-3 2.500V11H2.500zM8 5v2.200M8 9v.1',
  atencao: 'M8 2.500l6 11H2zM8 6.500v3M8 11.500v.1',
  cuidado: 'M5.500 2.200h5l3.300 3.300v5l-3.300 3.300h-5l-3.300-3.300v-5zM8 5v3.500M8 11v.1'
};
const SVG = 'http://www.w3.org/2000/svg';

/** O começo da caixa de destaque: o desenho e, se a pessoa não deu um título, o nome dela. */
class ComecoDaCaixa extends WidgetType {
  constructor(readonly estilo: EstiloDaCaixa, readonly rotulo: string, readonly semTitulo: boolean) { super(); }
  eq(outro: ComecoDaCaixa) { return outro.estilo === this.estilo && outro.rotulo === this.rotulo && outro.semTitulo === this.semTitulo; }
  toDOM() {
    const s = document.createElement('span');
    s.className = CLASSE + 'comeco-da-caixa';
    const desenho = document.createElementNS(SVG, 'svg');
    desenho.setAttribute('viewBox', '0 0 16 16');
    desenho.setAttribute('aria-hidden', 'true');
    const traco = document.createElementNS(SVG, 'path');
    traco.setAttribute('d', DESENHO_DA_CAIXA[this.estilo]);
    desenho.append(traco);
    s.append(desenho, this.semTitulo ? this.rotulo : '');
    return comNome(s, `Caixa de destaque: ${this.rotulo}`);
  }
}

type TipoDaMarcacao = MarcacaoDoLeaf['tipo'];
type MarcacaoDo<T extends TipoDaMarcacao> = Extract<MarcacaoDoLeaf, { tipo: T }>;

/** As linhas em que o corretor só acharia erros que não são. */
const SEM_CORRETOR = new Set(['cerca', 'codigo']);

/** A decoração de cada tipo de marcação da regra. */
const DECORACAO: { [T in TipoDaMarcacao]: (m: MarcacaoDo<T>) => Range<Decoration> } = {
  linha: m => Decoration.line({
    class: m.classe.split(' ').map(c => CLASSE_DA_LINHA + c).join(' '),
    attributes: SEM_CORRETOR.has(m.classe) ? { spellcheck: 'false' } : undefined
  }).range(m.inicio),
  esconder: m => Decoration.replace(m.leitura ? { widget: new Leitura(m.leitura) } : {}).range(m.inicio, m.fim),
  destaque: m => Decoration.mark({
    class: classesDoDestaque(m.marcas, m.link),
    attributes: m.link ? atributosDoLink(m.link) : undefined
  }).range(m.inicio, m.fim),
  marcador: m => Decoration.replace({ widget: new Bolinha() }).range(m.inicio, m.fim),
  caixinha: m => Decoration.replace({ widget: new Caixinha(m.marcada, m.troca, m.nome) }).range(m.inicio, m.fim),
  divisoria: m => Decoration.replace({ widget: new Divisoria() }).range(m.inicio, m.fim),
  realce: m => Decoration.mark({ class: CLASSE + 'realce' }).range(m.inicio, m.fim),
  etiqueta: m => Decoration.mark({ class: CLASSE + m.marca }).range(m.inicio, m.fim),
  chamada: m => Decoration.replace({ widget: new NumeroDaNota(m.nome, false, m.dica) }).range(m.inicio, m.fim),
  comecoDaNota: m => Decoration.replace({ widget: new NumeroDaNota(m.nome, true) }).range(m.inicio, m.fim),
  comecoDaCaixa: m => Decoration.replace({ widget: new ComecoDaCaixa(m.estilo, m.rotulo, m.semTitulo) }).range(m.inicio, m.fim)
};

const decoracao = (m: MarcacaoDoLeaf) => (DECORACAO[m.tipo] as (m: MarcacaoDoLeaf) => Range<Decoration>)(m);

/** As marcações só do Leaf, e se tomam o lugar do texto (então o cursor as pula inteiras). */
const TOMA_O_LUGAR_NO_LEAF: Record<Exclude<TipoDaMarcacao, Marcacao['tipo']>, boolean> = {
  realce: false, etiqueta: false, chamada: true, comecoDaNota: true, comecoDaCaixa: true
};
const toma = (m: MarcacaoDoLeaf) =>
  m.tipo in TOMA_O_LUGAR_NO_LEAF ? TOMA_O_LUGAR_NO_LEAF[m.tipo as keyof typeof TOMA_O_LUGAR_NO_LEAF] : tomaOLugar(m as Marcacao);

/** Se a pessoa usa o dedo (celular ou tablet), e não o mouse. A mesma condição está em estilo.css. */
const NO_TOQUE = '(pointer: coarse)';
export const porToque = () => window.matchMedia?.(NO_TOQUE).matches ?? false;   // o jsdom dos testes não tem matchMedia

/** O editor ganhou ou perdeu o foco. */
const mudouOFoco = StateEffect.define<boolean>();

/** Mostra os sinais da linha que começa ali; null os esconde. */
const mostrarSinais = StateEffect.define<number | null>();

/** Tudo o que o editor desenha de uma vez: as linhas lidas, as decorações e as que o cursor precisa pular inteiras. */
interface AoVivo {
  linhas: LinhaDoLeaf[];
  todas: DecorationSet;
  atomicas: DecorationSet;
  comFoco: boolean;
  /** Onde começa a linha que mostra os sinais, por causa dos dois cliques. */
  sinais: number | null;
  /** Onde estão as tabelas desenhadas. */
  tabelas: Intervalo[];
  /** A pessoa está escrevendo uma tabela à mão: ela fica em texto até o cursor sair. */
  tabelaEmTexto: boolean;
}

/** Os trechos do texto que são tabela. */
function tabelasDe(linhas: LinhaDoLeaf[]): Intervalo[] {
  const tabelas: Intervalo[] = [];
  linhas.forEach((linha, i) => {
    if (linha.tipo !== 'tabela') return;
    if (linhas[i - 1]?.tipo === 'tabela') tabelas[tabelas.length - 1].fim = linha.fim;
    else tabelas.push({ inicio: linha.inicio, fim: linha.fim });
  });
  return tabelas;
}

/** Monta as decorações do texto, com os sinais à vista na linha dos dois cliques ou, no celular, na linha do cursor. */
function desenhar(linhas: LinhaDoLeaf[], state: EditorState, comFoco: boolean, tabelaEmTexto: boolean, sinais: number | null): AoVivo {
  const comSinais = !comFoco ? null : porToque() ? state.selection.main.head : sinais;
  const aMostra = comSinais === null ? null : linhas[linhaDaPosicao(linhas, comSinais)];
  const todas: Range<Decoration>[] = [];
  const atomicas: Range<Decoration>[] = [];

  // Fica em texto a tabela que se está escrevendo à mão, e aquela em que a busca achou um trecho.
  const { from, to, empty } = state.selection.main;
  const emTexto = (t: Intervalo) => (tabelaEmTexto || !empty) && from >= t.inicio && to <= t.fim;
  const tabelas = tabelasDe(linhas).filter(t => !emTexto(t));
  for (const { inicio, fim } of tabelas) {
    const tabela = Decoration.replace({ widget: new TabelaAoVivo(state.sliceDoc(inicio, fim)), block: true }).range(inicio, fim);
    todas.push(tabela);
    atomicas.push(tabela);
  }

  for (const m of marcacoesDoLeaf(linhas, state.doc.toString())) {
    if (tabelas.some(t => m.inicio >= t.inicio && m.inicio <= t.fim)) continue;

    // Um trecho vazio (que a regra não desenha) não vira decoração: o CodeMirror recusa intervalo vazio em "replace".
    if (m.tipo !== 'linha' && m.inicio === m.fim) continue;

    if (aMostra && m.tipo !== 'linha' && toma(m) && m.inicio >= aMostra.inicio && m.fim <= aMostra.fim) {
      const sinal = Decoration.mark({ class: CLASSE + 'sinal' }).range(m.inicio, m.fim);
      todas.push(sinal);
      if (porToque()) atomicas.push(sinal);
      continue;
    }

    const faixa = decoracao(m);
    todas.push(faixa);
    if (toma(m) && m.tipo !== 'linha') atomicas.push(faixa);
  }

  return { linhas, todas: Decoration.set(todas, true), atomicas: Decoration.set(atomicas, true), comFoco, sinais, tabelas, tabelaEmTexto };
}

/** A linha dos dois cliques continua a mesma enquanto o cursor não sai dela. */
function sinaisDepois(sinais: number | null, linhas: LinhaDoLeaf[], tr: Transaction): number | null {
  for (const efeito of tr.effects) if (efeito.is(mostrarSinais)) return efeito.value;
  if (sinais === null) return null;
  const inicio = tr.changes.mapPos(sinais, -1);
  const linha = linhas[linhaDaPosicao(linhas, inicio)];
  const { from, to, empty } = tr.newSelection.main;
  // Três cliques escolhem a linha com a quebra dela.
  return linha.inicio === inicio && from >= inicio && to <= linha.fim + (empty ? 0 : 1) ? inicio : null;
}

/**
 * As linhas lidas do texto, refeitas só quando ele muda (o cursor andando não as refaz): o desenho, as teclas e a
 * escrita leem daqui.
 */
const aoVivo = StateField.define<AoVivo>({
  create: state => desenhar(lerTexto(state.doc.toString()), state, false, false, null),
  update: (valor, tr) => {
    let { comFoco } = valor;
    for (const efeito of tr.effects) if (efeito.is(mudouOFoco)) comFoco = efeito.value;
    const linhas = tr.docChanged ? lerTexto(tr.newDoc.toString()) : valor.linhas;
    const sinais = sinaisDepois(valor.sinais, linhas, tr);
    if (!tr.docChanged && !tr.selection && comFoco === valor.comFoco && sinais === valor.sinais) return valor;
    const digitou = tr.docChanged && tr.isUserEvent('input.type') && !tr.isUserEvent(ESCRITA_NA_TABELA);
    const naTabela = linhas[linhaDaPosicao(linhas, tr.state.selection.main.head)].tipo === 'tabela';
    return desenhar(linhas, tr.state, comFoco, naTabela && (digitou || valor.tabelaEmTexto), sinais);
  },
  provide: f => [
    EditorView.decorations.from(f, v => v.todas),
    EditorView.atomicRanges.of(view => view.state.field(f).atomicas)
  ]
});

/** O que a barra de formatação precisa do editor: o texto e o trecho escolhidos, e o jeito de aplicar uma regra. */
export interface ApiDoEditor {
  /** O texto inteiro e o trecho escolhido, agora. */
  escolha: () => Escolha | null;
  /** Aplica uma regra de `regras/formatacao.ts` ao trecho escolhido, e deixa o trecho novo escolhido. */
  aplicar: (regra: (escolha: Escolha) => Escolha) => void;
  /** Liga ou desliga uma marca (o negrito, o marca-texto…) no trecho escolhido ou, sem trecho, para o que se digitar. */
  marcar: (marca: MarcaDoLeaf) => void;
  /** Diz quem atende os atalhos da barra: a própria barra, que faz o mesmo que no clique. */
  quandoAtalho: (atender: (item: ItemDaBarra) => void) => void;
  /** Se a pessoa está escrevendo numa célula de tabela, onde só cabem as marcas. */
  naCelula: () => boolean;
  /** Escolhe o texto inteiro, com o título ou sem ele. */
  escolherTudo: (comTitulo: boolean) => void;
  /** Abre o painel de localizar e substituir. */
  localizar: () => void;
  /** Onde desenhar a barra que aparece junto do trecho escolhido. */
  lugarDaBarra: HTMLElement;
  /** Devolve o foco para onde a pessoa escreve. */
  focar: () => void;
  /** Leva o cursor para uma posição e deixa o texto em volta escolhido. */
  irPara: (inicio: number, fim?: number) => void;
}

/** O texto inteiro e o trecho escolhido, como as regras os leem. */
function escolhaDe(view: EditorView): Escolha {
  const { from, to } = view.state.selection.main;
  return { texto: view.state.doc.toString(), inicio: from, fim: to };
}

/** A mudança que leva ao resultado de uma regra: só o trecho que mudou, com a escolha nova. */
function mudancaPara(antes: string, resultado: Escolha, evento: string) {
  const { inicio, fim, texto } = diferenca(antes, resultado.texto);
  return {
    changes: { from: inicio, to: fim, insert: texto },
    selection: { anchor: resultado.inicio, head: resultado.fim },
    scrollIntoView: true,
    userEvent: evento
  };
}

/** Põe no editor o resultado de uma regra. */
const trocar = (view: EditorView, resultado: Escolha, evento: string) =>
  view.dispatch(mudancaPara(view.state.doc.toString(), resultado, evento));

/** Se o cursor ou o trecho escolhido encosta numa tabela desenhada: um sinal posto ali desmancharia o Markdown dela. */
const encostaEmTabela = (state: EditorState) => {
  const { from, to } = state.selection.main;
  return state.field(aoVivo).tabelas.some(t => from <= t.fim && to >= t.inicio);
};

/** Aplica a regra no editor: a regra devolve o texto novo, e o editor troca o texto e a escolha de uma vez. */
function aplicarNoEditor(view: EditorView, regra: (escolha: Escolha) => Escolha) {
  if (celulaEmFoco(view)) {
    aplicarNaCelula(view, regra);
    return;
  }
  if (encostaEmTabela(view.state)) return;
  const escolha = escolhaDe(view);
  const resultado = regra(escolha);
  if (resultado.texto !== escolha.texto) trocar(view, resultado, 'input.formatar');
}

/** A linha em que está o cursor. */
function linhaDoCursor(view: EditorView): LinhaDoLeaf {
  const { linhas } = view.state.field(aoVivo);
  return linhas[linhaDaPosicao(linhas, view.state.selection.main.head)];
}

/** A linha do cursor, se os dois cliques deixaram os sinais dela à vista: ali eles são texto comum. */
function linhaComSinais(state: EditorState): LinhaDoLeaf | null {
  const { linhas, sinais } = state.field(aoVivo);
  return sinais === null || porToque() ? null : linhas[linhaDaPosicao(linhas, sinais)];
}

/** Dois cliques mostram os sinais da linha em que caíram. A palavra que eles escolhem continua escolhida. */
function mostrarOsSinais(view: EditorView, evento: MouseEvent) {
  // A caixinha, a tabela e o número da nota têm clique próprio.
  if (porToque() || (evento.target as Element).closest('input, table, [role^="doc-"]')) return;
  view.dispatch({ effects: mostrarSinais.of(linhaDoCursor(view).inicio) });
}

/** O Esc esconde de novo os sinais que os dois cliques mostraram. */
function esconderOsSinais(view: EditorView): boolean {
  if (!linhaComSinais(view.state)) return false;
  view.dispatch({ effects: mostrarSinais.of(null) });
  return true;
}

/** O cursor que iria para antes do começo escondido da linha fica no começo do texto dela: na tela é o mesmo lugar. */
const cursorNoTexto = EditorState.transactionFilter.of(tr => {
  if (tr.docChanged || !tr.selection || !tr.newSelection.main.empty || porToque()) return tr;
  const { linhas, sinais } = tr.startState.field(aoVivo);
  const { head } = tr.newSelection.main;
  const onde = posicaoNoLeaf(linhas, head);
  return onde === head || linhas[linhaDaPosicao(linhas, head)].inicio === sinais ? tr : [tr, { selection: { anchor: onde } }];
});

/** A seta para a esquerda, no começo do texto de uma linha, vai para a de cima, sem parar no começo escondido. */
function setaParaALinhaDeCima(view: EditorView): boolean {
  const { empty, head } = view.state.selection.main;
  const { linhas, tabelas } = view.state.field(aoVivo);
  const { inicio } = linhaDoCursor(view);
  if (!empty || porToque() || linhaComSinais(view.state) || head === inicio || posicaoNoLeaf(linhas, inicio) !== head) return false;
  const tabela = tabelas.find(t => t.fim === inicio - 1);
  if (tabela) return entrarNaTabela(view, tabela.inicio, false);
  if (inicio > 0) view.dispatch({ selection: { anchor: inicio - 1 }, scrollIntoView: true, userEvent: 'select' });
  return true;
}

/** Aplica o resultado de uma tecla e avisa o leitor de tela se a linha perdeu a formatação (a bolinha, o título). */
function trocarAvisando(view: EditorView, resultado: Escolha, evento: string) {
  const antes = linhaDoCursor(view).tipo;
  trocar(view, resultado, evento);
  const aviso = formatacaoTirada(antes, linhaDoCursor(view).tipo);
  if (aviso) view.dispatch({ effects: EditorView.announce.of(aviso) });
}

/** O Enter que continua a lista, ou sai dela num item vazio (`enterNoLeaf`). Fora dela, o Enter de sempre. */
function enterNaLista(view: EditorView): boolean {
  const linha = linhaDoCursor(view);
  const conteudo = linha.inicio + linha.prefixo;
  const { empty, head } = view.state.selection.main;
  if (empty && head < conteudo && linhaComSinais(view.state)) return false;
  // Só há sinais escondidos dali ao fim da linha: o Enter vem depois deles, senão o "**" que fecha desceria sozinho.
  if (empty && soEscondido(view.state.field(aoVivo).linhas, head, linha.fim)) view.dispatch({ selection: { anchor: linha.fim } });
  const resultado = enterNoLeaf(linha, escolhaDe(view));
  if (!resultado) {
    // No começo do texto de um título, a linha nova entra acima dele; entre o "## " e o texto, o título se desfaria.
    if (!empty || linha.prefixo === 0 || head !== conteudo || conteudo === linha.fim) return false;
    view.dispatch({ changes: { from: linha.inicio, insert: '\n' }, scrollIntoView: true, userEvent: 'input' });
    return true;
  }
  trocarAvisando(view, resultado, 'input');
  return true;
}

/** O Backspace ("paraTras") e o Delete que apagam o que a pessoa vê, sem desmanchar a formatação (`apagarNoLeaf`). */
const apagarAoVivo = (paraTras: boolean, evento: string) => (view: EditorView): boolean => {
  // Ao lado de uma tabela, apagar entra nela, em vez de juntar a linha com o Markdown que não se vê.
  const { empty, head } = view.state.selection.main;
  const vizinha = view.state.field(aoVivo).tabelas.find(t => (paraTras ? head === t.fim || head === t.fim + 1 : head === t.inicio || head === t.inicio - 1));
  if (empty && vizinha) return entrarNaTabela(view, vizinha.inicio, !paraTras);
  // Com os sinais à vista, sai o caractere que se vê; no começo do texto, o Backspace tira o começo inteiro da linha.
  const aMostra = linhaComSinais(view.state);
  if (empty && aMostra && !(paraTras && head === aMostra.inicio + aMostra.prefixo)) return false;
  const { linhas } = view.state.field(aoVivo);
  const escolha = escolhaDe(view);
  // Antes do sinal da linha é como no começo do texto dela: senão o Backspace a juntaria à de cima com o sinal solto.
  if (escolha.inicio === escolha.fim) escolha.inicio = escolha.fim = posicaoNoLeaf(linhas, escolha.inicio);
  const resultado = apagarNoLeaf(linhas, escolha, paraTras);
  if (!resultado) return false;
  trocarAvisando(view, resultado, evento);
  return true;
};

/** A seta que chega a uma tabela entra nela, em vez de pular por cima. */
const setaParaTabela = (paraBaixo: boolean) => (view: EditorView): boolean => {
  const atual = view.state.selection.main;
  if (!atual.empty) return false;
  const { tabelas } = view.state.field(aoVivo);
  const alvo = view.moveVertically(atual, paraBaixo).head;
  const tabela = paraBaixo
    ? tabelas.find(t => t.inicio >= atual.head && alvo >= t.inicio)
    : tabelas.filter(t => t.fim <= atual.head && alvo <= t.fim).at(-1);
  return tabela ? entrarNaTabela(view, tabela.inicio, paraBaixo) : false;
};

/** O que se digita colado a uma tabela desenhada vai para um parágrafo próprio, e não para dentro do Markdown dela. */
const escreverForaDaTabela = EditorState.transactionFilter.of(tr => {
  if (!tr.docChanged || tr.isUserEvent(ESCRITA_NA_TABELA) || !(tr.isUserEvent('input.type') || tr.isUserEvent('input.paste'))) return tr;
  const { head, empty } = tr.startState.selection.main;
  const tabela = tr.startState.field(aoVivo).tabelas.find(t => head === t.inicio || head === t.fim);
  if (!empty || !tabela) return tr;
  let escrito = '';
  tr.changes.iterChanges((_de, _ate, _a, _b, texto) => { escrito += texto.toString(); });
  const antes = head === tabela.fim ? '\n\n' : '';
  const depois = antes ? '' : '\n\n';
  return {
    changes: { from: head, insert: antes + escrito + depois },
    selection: { anchor: head + antes.length + escrito.length },
    scrollIntoView: true,
    userEvent: 'input'
  };
});

/**
 * A barra junto do trecho escolhido. Só no computador: no celular, o menu do próprio aparelho (copiar, colar) abre ali, e a
 * barra de cima está sempre à mão.
 */
function barraNoTrecho(lugar: HTMLElement): Extension {
  const criar = () => ({ dom: lugar });
  return showTooltip.compute([aoVivo, 'selection'], (state): Tooltip | null => {
    const { from, empty } = state.selection.main;
    return empty || !state.field(aoVivo).comFoco || porToque() ? null : { pos: from, above: true, create: criar };
  });
}

/** Liga, desliga ou esquece a marca pendente. */
const porPendente = StateEffect.define<MarcaPendenteNoLeaf | null>();

/**
 * A marca que o B, o I ou o Código ligou ou desligou com o cursor parado: vale para o que se digitar ali. Some quando o
 * cursor vai para outro lugar ou o texto muda de outro jeito.
 */
const marcaPendente = StateField.define<MarcaPendenteNoLeaf | null>({
  create: () => null,
  update: (pendente, tr) => {
    for (const efeito of tr.effects) if (efeito.is(porPendente)) return efeito.value;
    if (!pendente || tr.docChanged) return null;
    // O foco que volta ao editor pode repor o cursor no mesmo lugar: aí a marca fica.
    const cursor = tr.newSelection.main;
    return cursor.empty && cursor.head === pendente.posicao ? pendente : null;
  }
});

/** Põe ou tira a marca do trecho escolhido; sem trecho, da palavra do cursor ou do que se digitar (`marcarNoCursorNoLeaf`). */
function marcar(view: EditorView, marca: MarcaDoLeaf) {
  if (celulaEmFoco(view)) {
    marcarNaCelula(view, marca);
    return;
  }
  if (encostaEmTabela(view.state)) return;
  const { texto, inicio, fim } = escolhaDe(view);
  if (inicio !== fim) {
    aplicarNoEditor(view, escolha => alternarMarcaNoLeaf(escolha, marca));
    return;
  }
  // Apertar de novo antes de digitar desiste da marca.
  if (view.state.field(marcaPendente)?.marca === marca) {
    view.dispatch({ effects: porPendente.of(null) });
    return;
  }
  const resultado = marcarNoCursorNoLeaf(texto, inicio, marca);
  if ('troca' in resultado) trocar(view, resultado.troca, 'input.formatar');
  else view.dispatch({ selection: { anchor: resultado.pendente.posicao }, effects: porPendente.of(resultado.pendente) });
}

/** Os eventos de quem digita ou cola. shortcut: a palavra que o teclado do celular vai compondo fica de fora, como no SEMPER; rever com o app de celular. */
const ESCRITA = new Set(['input.type', 'input.paste']);

/**
 * O que se digita ou cola entra do lado do sinal escondido que mantém a formatação (`ondeEscreverNoLeaf`), com a marca pendente
 * se houver (`escreverComMarcaNoLeaf`), e por cima de um trecho escolhido sem desmanchar a linha (`escreverNoEscolhidoNoLeaf`).
 */
const escreverNoLugar = EditorState.transactionFilter.of(tr => {
  const evento = tr.annotation(Transaction.userEvent);
  if (!tr.docChanged || !evento || !ESCRITA.has(evento)) return tr;
  const trocas: Troca[] = [];
  tr.changes.iterChanges((inicio, fim, _a, _b, texto) => trocas.push({ inicio, fim, texto: texto.toString() }));
  if (trocas.length !== 1) return tr;

  const { inicio, fim, texto } = trocas[0];
  const { linhas } = tr.startState.field(aoVivo);
  const antes = tr.startState.doc.toString();
  if (fim > inicio) {
    const resultado = escreverNoEscolhidoNoLeaf(linhas, { texto: antes, inicio, fim }, texto);
    return resultado ? mudancaPara(antes, resultado, evento) : tr;
  }

  const pendente = tr.startState.field(marcaPendente);
  // A marca vale no lugar em que foi ligada; um sinal escondido no meio não conta, porque na tela é o mesmo lugar.
  if (pendente && (pendente.posicao === inicio || soEscondido(linhas, Math.min(inicio, pendente.posicao), Math.max(inicio, pendente.posicao)))) {
    const resultado = escreverComMarcaNoLeaf(antes, pendente, texto);
    return { ...mudancaPara(antes, resultado.escolha, evento), effects: porPendente.of(resultado.pendente) };
  }

  if (linhaComSinais(tr.startState)) return tr;
  const onde = ondeEscreverNoLeaf(linhas, antes, inicio, texto);
  if (onde === inicio) return tr;
  return { changes: { from: onde, insert: texto }, selection: { anchor: onde + texto.length }, scrollIntoView: true, userEvent: evento };
});

/** Quanto fica à vista acima do lugar a que se vai. */
const FOLGA_AO_IR = 24;

/** O botão principal do mouse. */
const BOTAO_PRINCIPAL = 0;

/** O clique abaixo da última linha escrita cria uma linha nova ali. Se a última já está vazia, o cursor vai para ela, como sempre. */
function linhaNovaNoFim(evento: MouseEvent, view: EditorView): boolean {
  const { doc } = view.state;
  const embaixo = evento.clientY > view.documentTop + view.lineBlockAt(doc.length).bottom;
  if (!embaixo || evento.button !== BOTAO_PRINCIPAL || evento.shiftKey || !doc.lineAt(doc.length).text.trim()) return false;
  evento.preventDefault();
  view.dispatch({ changes: { from: doc.length, insert: '\n' }, selection: { anchor: doc.length + 1 }, scrollIntoView: true, userEvent: 'input' });
  view.focus();
  return true;
}

/** O corretor do navegador, que o CodeMirror desliga por padrão. */
const corretor = new Compartment();
const comCorretor = (ligado: boolean) => EditorView.contentAttributes.of({ spellcheck: String(ligado) });

/** Onde o "/" é só uma barra. */
const SEM_MENU = new Set<LinhaAoVivo['tipo']>(['cerca', 'codigo', 'tabela']);

interface Props {
  /** O texto do documento. Mudar por fora troca o conteúdo do editor. */
  texto: string;
  /** O título, que o Ctrl+Shift+A escolhe junto. */
  titulo?: string;
  aoMudarTitulo?: (titulo: string) => void;
  /** Chamado a cada tecla, com o texto inteiro já alterado. */
  aoMudar: (texto: string) => void;
  /** Recebe o que a barra de formatação precisa, assim que o editor existe. */
  aoPronto?: (api: ApiDoEditor) => void;
  /** Se o corretor do aparelho sublinha os erros. */
  corretor?: boolean;
  /** Falso enquanto o documento não está pronto para ser editado. */
  habilitado?: boolean;
}

export function EditorAoVivo({ texto, titulo = '', aoMudarTitulo, aoMudar, aoPronto, corretor: corrigir = true, habilitado = true }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const mudar = useRef(aoMudar);
  mudar.current = aoMudar;
  const doTitulo = useRef({ titulo, aoMudarTitulo });
  doTitulo.current = { titulo, aoMudarTitulo };
  const pronto = useRef(aoPronto);
  pronto.current = aoPronto;

  useEffect(() => {
    const pai = alvo.current;
    if (!pai) return;

    let atenderAtalho: (item: ItemDaBarra) => void = () => {};
    const lugarDaBarra = document.createElement('div');
    lugarDaBarra.className = 'barra-no-trecho';
    const extensoes: Extension[] = [
      history(),
      blocosAoVivo(state => state.field(aoVivo).linhas),
      keymap.of([
        { key: 'Enter', run: enterNaLista },
        { key: 'Backspace', run: apagarAoVivo(true, 'delete.backward') },
        { key: 'Delete', run: apagarAoVivo(false, 'delete.forward') },
        { key: 'Escape', run: esconderOsSinais },
        { key: 'ArrowLeft', run: setaParaALinhaDeCima },
        { key: 'Mod-ArrowLeft', run: setaParaALinhaDeCima },
        { key: 'ArrowDown', run: setaParaTabela(true) },
        { key: 'ArrowUp', run: setaParaTabela(false) },
        ...ITENS_DA_BARRA.map(item => ({
          key: teclaDe(item),
          run: () => {
            atenderAtalho(item);
            return true;
          }
        })),
        ...defaultKeymap,
        ...historyKeymap,
        // O CodeMirror só liga este no Mac e no Linux.
        { key: 'Mod-Shift-z', run: redo }
      ]),
      EditorView.lineWrapping,
      aoVivo,
      EditorView.focusChangeEffect.of((_estado, comFoco) => mudouOFoco.of(comFoco)),
      cursorNoTexto,
      marcaPendente,
      escreverNoLugar,
      escreverForaDaTabela,
      barraNoTrecho(lugarDaBarra),
      buscaNoTexto(state => state.field(aoVivo).linhas),
      menuDoTexto({
        podeAbrir: (state, posicao) => {
          const { linhas } = state.field(aoVivo);
          return !SEM_MENU.has(linhas[linhaDaPosicao(linhas, posicao)].tipo);
        },
        aoEscolher: (visor, resultado) => {
          trocar(visor, resultado, 'input.menu');
          entrarNaTabela(visor, resultado.inicio, true);
        }
      }),
      tituloJunto(() => doTitulo.current.titulo, novo => doTitulo.current.aoMudarTitulo?.(novo)),
      colarFormatado(state => state.field(aoVivo).linhas, () => doTitulo.current.titulo),
      EditorView.domEventHandlers({
        mousedown: (evento, view) => abrirLinkDoClique(evento) || linhaNovaNoFim(evento, view),
        // Ao fechar uma janela, o navegador devolve o foco com o cursor no começo do texto: põe de volta onde estava.
        focus: (evento, view) => {
          if (!(evento.relatedTarget as Element | null)?.closest('dialog')) return;
          const { anchor, head } = view.state.selection.main;
          const [de, ate] = [view.domAtPos(anchor), view.domAtPos(head)];
          document.getSelection()?.setBaseAndExtent(de.node, de.offset, ate.node, ate.offset);
        }
      }),
      corretor.of(comCorretor(corrigir)),
      EditorState.readOnly.of(false),
      EditorView.updateListener.of(update => {
        if (update.docChanged) mudar.current(update.state.doc.toString());
      })
    ];

    const view = new EditorView({
      state: EditorState.create({ doc: texto, extensions: extensoes }),
      parent: pai
    });
    editor.current = view;
    // Direto no elemento: o CodeMirror não repassa o clique que cai num desenho, como a bolinha da lista.
    view.contentDOM.addEventListener('dblclick', evento => mostrarOsSinais(view, evento));
    // No celular, o foco mostraria os sinais e abriria o teclado antes de a pessoa tocar no texto.
    if (!porToque()) view.focus();
    // O cursor começa no texto, logo depois do sinal da primeira linha.
    const primeira = lerTexto(texto)[0];
    const comecoDoTexto = primeira ? Math.min(primeira.inicio + primeira.prefixo, view.state.doc.length) : 0;
    view.dispatch({ selection: { anchor: comecoDoTexto } });

    pronto.current?.({
      escolha: () => {
        const atual = editor.current;
        return atual ? escolhaDe(atual) : null;
      },
      aplicar: regra => {
        const atual = editor.current;
        if (atual) aplicarNoEditor(atual, regra);
      },
      marcar: marca => {
        if (editor.current) marcar(editor.current, marca);
      },
      quandoAtalho: atender => {
        atenderAtalho = atender;
      },
      naCelula: () => !!editor.current && celulaEmFoco(editor.current) !== null,
      escolherTudo: comTitulo => {
        if (editor.current) escolherTudo(editor.current, comTitulo);
      },
      localizar: () => {
        if (editor.current) openSearchPanel(editor.current);
      },
      lugarDaBarra,
      focar: () => editor.current?.focus(),
      irPara: (inicio, fim) => {
        const atual = editor.current;
        if (!atual) return;
        atual.dispatch({ selection: { anchor: inicio, head: fim ?? inicio }, effects: EditorView.scrollIntoView(inicio, { y: 'start', yMargin: FOLGA_AO_IR }) });
        atual.focus();
      }
    });

    return () => {
      view.destroy();
      editor.current = null;
    };
    // O editor é criado uma vez; o texto de fora chega pelo efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = editor.current;
    // Logo depois de criado, o editor ainda vai avisar que ganhou o foco, e outra mudança no meio faria esse aviso se perder.
    if (view && view.contentDOM.getAttribute('spellcheck') !== String(corrigir)) view.dispatch({ effects: corretor.reconfigure(comCorretor(corrigir)) });
  }, [corrigir]);

  // Outro documento (ou o mesmo texto recarregado do disco): troca o conteúdo sem passar por "aoMudar".
  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    const atual = view.state.doc.toString();
    if (atual === texto) return;
    view.dispatch({ changes: { from: 0, to: atual.length, insert: texto } });
  }, [texto]);

  return <div className="editor-ao-vivo" ref={alvo} data-habilitado={habilitado} />;
}
