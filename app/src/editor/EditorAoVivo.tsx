// O editor ao vivo do Leaf: o texto continua sendo Markdown puro; a regra de `regras/aoVivo.ts` diz o que esconder,
// o que destacar e o que desenhar no lugar dos sinais, e aqui isso vira decoração do CodeMirror.
//
// A MARGEM (pedido do dono, 28/11): o texto fica alinhado numa coluna, e à esquerda dela há uma faixa reservada. Os
// sinais do começo da linha ("## ", "- ", "> ", "- [ ] ") moram nessa faixa. Quando o cursor vai para a beirada
// esquerda da linha, o sinal daquela linha aparece na faixa — e como a faixa já estava reservada, o texto não sai do
// lugar. Ali o sinal volta a ser texto de verdade: o Backspace tira um sinal e o que se digita entra na posição.
// Em qualquer outra posição da linha, o sinal fica escondido, como no SEMPER.
//
// NO CELULAR (pedido do dono, 23/12/2026) não há margem: os sinais ficam escondidos, e o toque numa linha mostra todos os
// dela, no próprio lugar. As teclas continuam seguindo as regras, então apagar e escrever ali não estraga a formatação.
//
// O Enter, o Backspace, o Delete e o que se digita seguem as regras do SEMPER, menos com o cursor na margem: ali o sinal é texto comum.
// Ainda falta, em relação ao SEMPER: as setas pularem os sinais escondidos (`soEscondido`).
import { EditorState, StateEffect, StateField, Transaction, type Extension, type Range } from '@codemirror/state';
import { openSearchPanel } from '@codemirror/search';
import { Decoration, EditorView, keymap, showTooltip, WidgetType, type DecorationSet, type Tooltip } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { useEffect, useRef } from 'react';
import {
  apagar,
  continuarLista,
  diferenca,
  escreverComMarca,
  escreverNoEscolhido,
  formatacaoTirada,
  linhaDaPosicao,
  linhasAoVivo,
  marcacoesAoVivo,
  marcarNoCursor,
  ondeEscrever,
  posicaoDoCursor,
  soEscondido,
  tomaOLugar,
  type LinhaAoVivo,
  type Marcacao,
  type MarcacaoDo,
  type MarcaPendente,
  type TipoDaMarcacao,
  type Troca
} from '../regras/aoVivo';
import { alternarMarca, comecoDaLinha, type Escolha, type Intervalo, type MarcaDoBotao } from '../regras/formatacao';
import { buscaNoTexto } from './busca';
import { abrirLinkDoClique, atributosDoLink, CLASSE, classesDoDestaque } from './destaques';
import { menuDoTexto } from './menuDoTexto';
import { celulaEmFoco, entrarNaTabela, ESCRITA_NA_TABELA, marcarNaCelula, TabelaAoVivo } from './tabelaAoVivo';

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

/** A decoração de cada tipo de marcação da regra. */
const DECORACAO: { [T in TipoDaMarcacao]: (m: MarcacaoDo<T>) => Range<Decoration> } = {
  linha: m => Decoration.line({ class: m.classe.split(' ').map(c => CLASSE_DA_LINHA + c).join(' ') }).range(m.inicio),
  esconder: m => Decoration.replace(m.leitura ? { widget: new Leitura(m.leitura) } : {}).range(m.inicio, m.fim),
  destaque: m => Decoration.mark({
    class: classesDoDestaque(m.marcas, m.link),
    attributes: m.link ? atributosDoLink(m.link) : undefined
  }).range(m.inicio, m.fim),
  marcador: m => Decoration.replace({ widget: new Bolinha() }).range(m.inicio, m.fim),
  caixinha: m => Decoration.replace({ widget: new Caixinha(m.marcada, m.troca, m.nome) }).range(m.inicio, m.fim),
  divisoria: m => Decoration.replace({ widget: new Divisoria() }).range(m.inicio, m.fim)
};

const decoracao = (m: Marcacao) => (DECORACAO[m.tipo] as (m: Marcacao) => Range<Decoration>)(m);

/** Se a pessoa usa o dedo (celular ou tablet), e não o mouse. A mesma condição tira a faixa da margem em estilo.css. */
const NO_TOQUE = '(pointer: coarse)';
export const porToque = () => window.matchMedia?.(NO_TOQUE).matches ?? false;   // o jsdom dos testes não tem matchMedia

/** O editor ganhou ou perdeu o foco. */
const mudouOFoco = StateEffect.define<boolean>();

/** Tudo o que o editor desenha de uma vez: as linhas lidas, as decorações e as que o cursor precisa pular inteiras. */
interface AoVivo {
  linhas: LinhaAoVivo[];
  todas: DecorationSet;
  atomicas: DecorationSet;
  comFoco: boolean;
  /** Onde estão as tabelas desenhadas. */
  tabelas: Intervalo[];
  /** A pessoa está escrevendo uma tabela à mão: ela fica em texto até o cursor sair. */
  tabelaEmTexto: boolean;
}

/** As marcações que desenham o começo da linha (o título, a lista e a tarefa). */
const DESENHA_O_PREFIXO: Record<TipoDaMarcacao, boolean> = {
  linha: false,
  esconder: true,
  destaque: false,
  marcador: true,
  caixinha: true,
  divisoria: false
};

/** Uma marcação que tem começo e fim (tudo menos a da linha inteira). */
type MarcacaoComFaixa = Exclude<Marcacao, { tipo: 'linha' }>;

/** Se esta marcação é o começo da linha (e não um sinal do meio dela, como os "**"). */
function ehOPrefixoDa(m: Marcacao, linha: LinhaAoVivo): m is MarcacaoComFaixa {
  return (
    m.tipo !== 'linha' &&
    DESENHA_O_PREFIXO[m.tipo] &&
    linha.prefixo > 0 &&
    m.inicio === linha.inicio &&
    m.fim === linha.inicio + linha.prefixo
  );
}

/**
 * A linha cujo sinal aparece na margem: aquela em que o cursor está, sem nada escolhido, e só se ele estiver antes
 * do fim do sinal — na beirada da linha ou dentro do sinal. Logo depois do sinal, que é onde se escreve o texto, ele
 * fica escondido.
 */
function linhaDaMargem(linhas: LinhaAoVivo[], state: EditorState): LinhaAoVivo | null {
  const selecao = state.selection.main;
  if (!selecao.empty || porToque()) return null;
  const linhaDoTexto = state.doc.lineAt(selecao.head);
  const linha = linhas.find(candidata => candidata.inicio === linhaDoTexto.from);
  if (!linha || linha.prefixo === 0) return null;
  return selecao.head < linha.inicio + linha.prefixo ? linha : null;
}

/** Os trechos do texto que são tabela. */
function tabelasDe(linhas: LinhaAoVivo[]): Intervalo[] {
  const tabelas: Intervalo[] = [];
  linhas.forEach((linha, i) => {
    if (linha.tipo !== 'tabela') return;
    if (linhas[i - 1]?.tipo === 'tabela') tabelas[tabelas.length - 1].fim = linha.fim;
    else tabelas.push({ inicio: linha.inicio, fim: linha.fim });
  });
  return tabelas;
}

/** Monta as decorações do texto, com o sinal da linha do cursor à vista: na margem ou, no celular, no próprio lugar. */
function desenhar(linhas: LinhaAoVivo[], state: EditorState, comFoco: boolean, tabelaEmTexto: boolean): AoVivo {
  const naMargem = linhaDaMargem(linhas, state);
  const tocada = comFoco && porToque() ? linhas[linhaDaPosicao(linhas, state.selection.main.head)] : null;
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

  for (const m of marcacoesAoVivo(linhas)) {
    if (tabelas.some(t => m.inicio >= t.inicio && m.inicio <= t.fim)) continue;

    // Um trecho vazio (que a regra não desenha) não vira decoração: o CodeMirror recusa intervalo vazio em "replace".
    if (m.tipo !== 'linha' && m.inicio === m.fim) continue;

    // O sinal da linha do cursor vai para a margem como texto de verdade: dá para apagar e escrever em cima dele,
    // e o texto não sai do lugar porque a faixa da margem já estava reservada.
    if (naMargem && ehOPrefixoDa(m, naMargem)) {
      todas.push(Decoration.mark({ class: CLASSE + 'na-margem' }).range(m.inicio, m.fim));
      continue;
    }

    if (tocada && m.tipo !== 'linha' && tomaOLugar(m) && m.inicio >= tocada.inicio && m.fim <= tocada.fim) {
      const sinal = Decoration.mark({ class: CLASSE + 'sinal' }).range(m.inicio, m.fim);
      todas.push(sinal);
      atomicas.push(sinal);
      continue;
    }

    const faixa = decoracao(m);
    todas.push(faixa);
    if (tomaOLugar(m) && m.tipo !== 'linha') atomicas.push(faixa);
  }

  return { linhas, todas: Decoration.set(todas, true), atomicas: Decoration.set(atomicas, true), comFoco, tabelas, tabelaEmTexto };
}

/**
 * As linhas lidas do texto, refeitas só quando ele muda (o cursor andando não as refaz): o desenho, as teclas e a
 * escrita leem daqui.
 */
const aoVivo = StateField.define<AoVivo>({
  create: state => desenhar(linhasAoVivo(state.doc.toString()), state, false, false),
  update: (valor, tr) => {
    let { comFoco } = valor;
    for (const efeito of tr.effects) if (efeito.is(mudouOFoco)) comFoco = efeito.value;
    if (!tr.docChanged && !tr.selection && comFoco === valor.comFoco) return valor;
    const linhas = tr.docChanged ? linhasAoVivo(tr.newDoc.toString()) : valor.linhas;
    const digitou = tr.docChanged && tr.isUserEvent('input.type') && !tr.isUserEvent(ESCRITA_NA_TABELA);
    const naTabela = linhas[linhaDaPosicao(linhas, tr.state.selection.main.head)].tipo === 'tabela';
    return desenhar(linhas, tr.state, comFoco, naTabela && (digitou || valor.tabelaEmTexto));
  },
  provide: f => [
    EditorView.decorations.from(f, v => v.todas),
    EditorView.atomicRanges.of(view => view.state.field(f).atomicas)
  ]
});

/** O atalho que o SEMPER usa para o negrito e o itálico (a tabela ATALHOS do TextoFormatado). */
const ATALHOS_DA_BARRA = [
  { key: 'Mod-b', marca: 'negrito' as const },
  { key: 'Mod-i', marca: 'italico' as const }
];

/** O que a barra de formatação precisa do editor: o texto e o trecho escolhidos, e o jeito de aplicar uma regra. */
export interface ApiDoEditor {
  /** O texto inteiro e o trecho escolhido, agora. */
  escolha: () => Escolha | null;
  /** Aplica uma regra de `regras/formatacao.ts` ao trecho escolhido, e deixa o trecho novo escolhido. */
  aplicar: (regra: (escolha: Escolha) => Escolha) => void;
  /** Liga ou desliga o negrito, o itálico ou o código no trecho escolhido ou, sem trecho, para o que se digitar. */
  marcar: (marca: MarcaDoBotao) => void;
  /** Se a pessoa está escrevendo numa célula de tabela, onde só cabem negrito, itálico e código. */
  naCelula: () => boolean;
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
  if (encostaEmTabela(view.state)) return;
  const escolha = escolhaDe(view);
  const resultado = regra(escolha);
  if (resultado.texto !== escolha.texto) trocar(view, resultado, 'input.formatar');
}

/** A linha em que está o cursor. */
function linhaDoCursor(view: EditorView): LinhaAoVivo {
  const { linhas } = view.state.field(aoVivo);
  return linhas[linhaDaPosicao(linhas, view.state.selection.main.head)];
}

/** Se o cursor está na margem, onde o sinal da linha é texto comum e as teclas fazem o de sempre. */
const naMargem = (state: EditorState) => linhaDaMargem(state.field(aoVivo).linhas, state) !== null;

/** Aplica o resultado de uma tecla e avisa o leitor de tela se a linha perdeu a formatação (a bolinha, o título). */
function trocarAvisando(view: EditorView, resultado: Escolha, evento: string) {
  const antes = linhaDoCursor(view).tipo;
  trocar(view, resultado, evento);
  const aviso = formatacaoTirada(antes, linhaDoCursor(view).tipo);
  if (aviso) view.dispatch({ effects: EditorView.announce.of(aviso) });
}

/** O Enter que continua a lista, ou sai dela num item vazio (`continuarLista`). Fora dela, o Enter de sempre. */
function enterNaLista(view: EditorView): boolean {
  if (naMargem(view.state)) return false;
  const linha = linhaDoCursor(view);
  const { empty, head } = view.state.selection.main;
  // Só há sinais escondidos dali ao fim da linha: o Enter vem depois deles, senão o "**" que fecha desceria sozinho.
  if (empty && soEscondido(view.state.field(aoVivo).linhas, head, linha.fim)) view.dispatch({ selection: { anchor: linha.fim } });
  const resultado = continuarLista(linha, escolhaDe(view));
  if (!resultado) return false;
  trocarAvisando(view, resultado, 'input');
  return true;
}

/**
 * O Backspace com o cursor na beirada esquerda de uma linha que tem sinal: tira o primeiro sinal ("## " vira "# ")
 * em vez de juntar a linha com a de cima. É assim que se desmancha a formatação pela margem.
 */
function apagarOMarcadorNoComeco(view: EditorView): boolean {
  const selecao = view.state.selection.main;
  if (!selecao.empty || porToque()) return false;
  const linha = view.state.doc.lineAt(selecao.head);
  if (selecao.head !== linha.from) return false;
  if (comecoDaLinha(linha.text).length === 0) return false;
  view.dispatch({ changes: { from: linha.from, to: linha.from + 1 }, userEvent: 'delete.backward' });
  return true;
}

/** O Backspace ("paraTras") e o Delete que apagam o que a pessoa vê, sem desmanchar a formatação (`apagar`). */
const apagarAoVivo = (paraTras: boolean, evento: string) => (view: EditorView): boolean => {
  // Ao lado de uma tabela, apagar entra nela, em vez de juntar a linha com o Markdown que não se vê.
  const { empty, head } = view.state.selection.main;
  const vizinha = view.state.field(aoVivo).tabelas.find(t => (paraTras ? head === t.fim || head === t.fim + 1 : head === t.inicio || head === t.inicio - 1));
  if (empty && vizinha) return entrarNaTabela(view, vizinha.inicio, !paraTras);
  if (naMargem(view.state)) return false;
  const { linhas } = view.state.field(aoVivo);
  const escolha = escolhaDe(view);
  // Antes do sinal da linha é como no começo do texto dela: senão o Backspace a juntaria à de cima com o sinal solto.
  if (escolha.inicio === escolha.fim) escolha.inicio = escolha.fim = posicaoDoCursor(linhas, escolha.inicio);
  const resultado = apagar(linhas, escolha, paraTras);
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
const porPendente = StateEffect.define<MarcaPendente | null>();

/**
 * A marca que o B, o I ou o Código ligou ou desligou com o cursor parado: vale para o que se digitar ali. Some quando o
 * cursor vai para outro lugar ou o texto muda de outro jeito.
 */
const marcaPendente = StateField.define<MarcaPendente | null>({
  create: () => null,
  update: (pendente, tr) => {
    for (const efeito of tr.effects) if (efeito.is(porPendente)) return efeito.value;
    if (!pendente || tr.docChanged) return null;
    // O foco que volta ao editor pode repor o cursor no mesmo lugar: aí a marca fica.
    const cursor = tr.newSelection.main;
    return cursor.empty && cursor.head === pendente.posicao ? pendente : null;
  }
});

/** Põe ou tira a marca do trecho escolhido; sem trecho, da palavra do cursor ou do que se digitar (`marcarNoCursor`). */
function marcar(view: EditorView, marca: MarcaDoBotao) {
  if (celulaEmFoco(view)) {
    marcarNaCelula(view, marca);
    return;
  }
  if (encostaEmTabela(view.state)) return;
  const { texto, inicio, fim } = escolhaDe(view);
  if (inicio !== fim) {
    aplicarNoEditor(view, escolha => alternarMarca(escolha, marca));
    return;
  }
  // Apertar de novo antes de digitar desiste da marca.
  if (view.state.field(marcaPendente)?.marca === marca) {
    view.dispatch({ effects: porPendente.of(null) });
    return;
  }
  const resultado = marcarNoCursor(view.state.field(aoVivo).linhas, texto, inicio, marca);
  if ('troca' in resultado) trocar(view, resultado.troca, 'input.formatar');
  else view.dispatch({ selection: { anchor: resultado.pendente.posicao }, effects: porPendente.of(resultado.pendente) });
}

/** Os eventos de quem digita ou cola. shortcut: a palavra que o teclado do celular vai compondo fica de fora, como no SEMPER; rever com o app de celular. */
const ESCRITA = new Set(['input.type', 'input.paste']);

/**
 * O que se digita ou cola entra do lado do sinal escondido que mantém a formatação (`ondeEscrever`), com a marca pendente
 * se houver (`escreverComMarca`), e por cima de um trecho escolhido sem desmanchar a linha (`escreverNoEscolhido`).
 */
const escreverNoLugar = EditorState.transactionFilter.of(tr => {
  const evento = tr.annotation(Transaction.userEvent);
  if (!tr.docChanged || !evento || !ESCRITA.has(evento) || naMargem(tr.startState)) return tr;
  const trocas: Troca[] = [];
  tr.changes.iterChanges((inicio, fim, _a, _b, texto) => trocas.push({ inicio, fim, texto: texto.toString() }));
  if (trocas.length !== 1) return tr;

  const { inicio, fim, texto } = trocas[0];
  const { linhas } = tr.startState.field(aoVivo);
  const antes = tr.startState.doc.toString();
  if (fim > inicio) {
    const resultado = escreverNoEscolhido(linhas, { texto: antes, inicio, fim }, texto);
    return resultado ? mudancaPara(antes, resultado, evento) : tr;
  }

  const pendente = tr.startState.field(marcaPendente);
  // A marca vale no lugar em que foi ligada; um sinal escondido no meio não conta, porque na tela é o mesmo lugar.
  if (pendente && (pendente.posicao === inicio || soEscondido(linhas, Math.min(inicio, pendente.posicao), Math.max(inicio, pendente.posicao)))) {
    const resultado = escreverComMarca(linhas, antes, pendente, texto);
    return { ...mudancaPara(antes, resultado.escolha, evento), effects: porPendente.of(resultado.pendente) };
  }

  const onde = ondeEscrever(linhas, antes, inicio, texto);
  if (onde === inicio) return tr;
  return { changes: { from: onde, insert: texto }, selection: { anchor: onde + texto.length }, scrollIntoView: true, userEvent: evento };
});

/** Onde o "/" é só uma barra. */
const SEM_MENU = new Set<LinhaAoVivo['tipo']>(['cerca', 'codigo', 'tabela']);

interface Props {
  /** O texto do documento. Mudar por fora troca o conteúdo do editor. */
  texto: string;
  /** Chamado a cada tecla, com o texto inteiro já alterado. */
  aoMudar: (texto: string) => void;
  /** Recebe o que a barra de formatação precisa, assim que o editor existe. */
  aoPronto?: (api: ApiDoEditor) => void;
  /** Falso enquanto o documento não está pronto para ser editado. */
  habilitado?: boolean;
}

export function EditorAoVivo({ texto, aoMudar, aoPronto, habilitado = true }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const mudar = useRef(aoMudar);
  mudar.current = aoMudar;
  const pronto = useRef(aoPronto);
  pronto.current = aoPronto;

  useEffect(() => {
    const pai = alvo.current;
    if (!pai) return;

    const lugarDaBarra = document.createElement('div');
    lugarDaBarra.className = 'barra-no-trecho';
    const extensoes: Extension[] = [
      history(),
      keymap.of([
        { key: 'Enter', run: enterNaLista },
        { key: 'Backspace', run: apagarOMarcadorNoComeco },
        { key: 'Backspace', run: apagarAoVivo(true, 'delete.backward') },
        { key: 'Delete', run: apagarAoVivo(false, 'delete.forward') },
        { key: 'ArrowDown', run: setaParaTabela(true) },
        { key: 'ArrowUp', run: setaParaTabela(false) },
        ...ATALHOS_DA_BARRA.map(({ key, marca }) => ({
          key,
          run: (view: EditorView) => {
            marcar(view, marca);
            return true;
          }
        })),
        ...defaultKeymap,
        ...historyKeymap
      ]),
      EditorView.lineWrapping,
      aoVivo,
      EditorView.focusChangeEffect.of((_estado, comFoco) => mudouOFoco.of(comFoco)),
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
      EditorView.domEventHandlers({ mousedown: abrirLinkDoClique }),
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
    // No celular, o foco mostraria os sinais e abriria o teclado antes de a pessoa tocar no texto.
    if (!porToque()) view.focus();
    // O cursor começa no texto, logo depois do sinal da primeira linha (e não na margem): a margem só aparece
    // quando a pessoa leva o cursor para a beirada da linha.
    const primeira = linhasAoVivo(texto)[0];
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
      naCelula: () => !!editor.current && celulaEmFoco(editor.current) !== null,
      localizar: () => {
        if (editor.current) openSearchPanel(editor.current);
      },
      lugarDaBarra,
      focar: () => editor.current?.focus(),
      irPara: (inicio, fim) => {
        const atual = editor.current;
        if (!atual) return;
        atual.dispatch({ selection: { anchor: inicio, head: fim ?? inicio } });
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
