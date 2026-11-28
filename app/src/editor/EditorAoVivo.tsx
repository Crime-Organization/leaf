// O editor ao vivo do Leaf: o texto continua sendo Markdown puro; a regra de `regras/aoVivo.ts` diz o que esconder,
// o que destacar e o que desenhar no lugar dos sinais, e aqui isso vira decoração do CodeMirror.
//
// Esta é a primeira versão da tela. Ainda faltam, em relação ao SEMPER:
//   - o cursor pular os sinais escondidos com as setas e o Backspace não desmanchar a formatação (`soEscondido`, `apagar`);
//   - a barra de formatação e os atalhos Ctrl+B / Ctrl+I (`formatacao.ts`);
//   - a leitura formatada sem edição (`TextoFormatado`).
// A regra já está aqui inteira: é ela que manda, não esta tela.
import { Compartment, EditorState, StateField, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { useEffect, useRef } from 'react';
import { linhasAoVivo, marcacoesAoVivo, tomaOLugar, type LinhaAoVivo, type Marcacao, type MarcacaoDo, type TipoDaMarcacao, type Troca } from '../regras/aoVivo';
import { alternarMarca, type Escolha, type Marca } from '../regras/formatacao';

/** O prefixo das classes dos trechos e dos desenhos (as cores e os tamanhos ficam em estilo.css). */
const CLASSE = 'ao-vivo-';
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

/** As classes de um trecho destacado (negrito, itálico, tachado, código, link). */
const classesDoDestaque = (marcas: Marca[], link?: string) =>
  [...marcas, ...(link ? ['link'] : [])].map(m => CLASSE + m).join(' ');

/** A decoração de cada tipo de marcação da regra. */
const DECORACAO: { [T in TipoDaMarcacao]: (m: MarcacaoDo<T>) => Range<Decoration> } = {
  linha: m => Decoration.line({ class: m.classe.split(' ').map(c => CLASSE_DA_LINHA + c).join(' ') }).range(m.inicio),
  esconder: m => Decoration.replace(m.leitura ? { widget: new Leitura(m.leitura) } : {}).range(m.inicio, m.fim),
  destaque: m => Decoration.mark({
    class: classesDoDestaque(m.marcas, m.link),
    attributes: m.link ? { 'data-endereco': m.link, title: 'Ctrl+clique para abrir o link' } : undefined
  }).range(m.inicio, m.fim),
  marcador: m => Decoration.replace({ widget: new Bolinha() }).range(m.inicio, m.fim),
  caixinha: m => Decoration.replace({ widget: new Caixinha(m.marcada, m.troca, m.nome) }).range(m.inicio, m.fim),
  divisoria: m => Decoration.replace({ widget: new Divisoria() }).range(m.inicio, m.fim)
};

const decoracao = (m: Marcacao) => (DECORACAO[m.tipo] as (m: Marcacao) => Range<Decoration>)(m);

/** Tudo o que o editor desenha de uma vez: as linhas lidas, as decorações e as que o cursor precisa pular inteiras. */
interface AoVivo {
  linhas: LinhaAoVivo[];
  todas: DecorationSet;
  atomicas: DecorationSet;
}

/**
 * Como o editor mostra os sinais do Markdown (escolha do dono, 28/11):
 *   'escondida' — o do SEMPER: o sinal some e a lista vira bolinha, a tarefa vira caixinha;
 *   'suave'     — o sinal fica à vista, apagado, como texto de verdade.
 */
export type ModoDaMarcacao = 'escondida' | 'suave';

/**
 * Os sinais que, no modo suave, aparecem apagados em vez de sumirem: o começo de linha (título, citação, lista e
 * tarefa), os sinais do meio da linha (negrito, itálico, código, link) e a linha divisória. Como viram texto de
 * verdade, dá para apagar e escrever em cima deles — basta pôr o cursor na beirada esquerda da linha.
 */
const APARECE_NO_SUAVE: Record<TipoDaMarcacao, boolean> = {
  linha: false,
  esconder: true,
  destaque: false,
  marcador: true,
  caixinha: true,
  divisoria: true
};

function montar(texto: string, modo: ModoDaMarcacao): AoVivo {
  const linhas = linhasAoVivo(texto);
  const todas: Range<Decoration>[] = [];
  const atomicas: Range<Decoration>[] = [];
  for (const m of marcacoesAoVivo(linhas)) {
    // Um trecho vazio (que a regra não desenha) não vira decoração: o CodeMirror recusa intervalo vazio em "replace".
    if (m.tipo !== 'linha' && m.inicio === m.fim) continue;
    // No modo suave o sinal não é escondido nem trocado por um desenho: ele fica ali, apagado, como texto de verdade.
    if (modo === 'suave' && m.tipo !== 'linha' && APARECE_NO_SUAVE[m.tipo]) {
      todas.push(Decoration.mark({ class: CLASSE + 'suave' }).range(m.inicio, m.fim));
      continue;
    }
    const faixa = decoracao(m);
    todas.push(faixa);
    if (tomaOLugar(m) && m.tipo !== 'linha') atomicas.push(faixa);
  }
  return { linhas, todas: Decoration.set(todas, true), atomicas: Decoration.set(atomicas, true) };
}

/**
 * As linhas lidas do texto, refeitas só quando ele muda: o desenho, as teclas e a escrita leem daqui. O modo entra
 * por um `Compartment`, para trocar sem perder o texto, o cursor nem o histórico do Ctrl+Z.
 */
const campoAoVivo = (modo: ModoDaMarcacao) =>
  StateField.define<AoVivo>({
    create: s => montar(s.doc.toString(), modo),
    update: (valor, tr) => (tr.docChanged ? montar(tr.newDoc.toString(), modo) : valor),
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
  /** Devolve o foco para onde a pessoa escreve. */
  focar: () => void;
}

/** Aplica a regra no editor: a regra devolve o texto novo, e o editor troca o texto e a escolha de uma vez. */
function aplicarNoEditor(view: EditorView, regra: (escolha: Escolha) => Escolha) {
  const texto = view.state.doc.toString();
  const { from, to } = view.state.selection.main;
  const resultado = regra({ texto, inicio: from, fim: to });
  if (resultado.texto === texto) return;
  view.dispatch({
    changes: { from: 0, to: texto.length, insert: resultado.texto },
    selection: { anchor: resultado.inicio, head: resultado.fim },
    userEvent: 'input.formatar'
  });
}

interface Props {
  /** O texto do documento. Mudar por fora troca o conteúdo do editor. */
  texto: string;
  /** Chamado a cada tecla, com o texto inteiro já alterado. */
  aoMudar: (texto: string) => void;
  /** Recebe o que a barra de formatação precisa, assim que o editor existe. */
  aoPronto?: (api: ApiDoEditor) => void;
  /** Como os sinais do Markdown aparecem. O padrão é o do SEMPER: escondidos. */
  modoDaMarcacao?: ModoDaMarcacao;
  /** Falso enquanto o documento não está pronto para ser editado. */
  habilitado?: boolean;
}

export function EditorAoVivo({ texto, aoMudar, aoPronto, modoDaMarcacao = 'escondida', habilitado = true }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const mudar = useRef(aoMudar);
  mudar.current = aoMudar;
  const pronto = useRef(aoPronto);
  pronto.current = aoPronto;
  /** O compartimento do modo das marcações: trocar por dentro não perde texto, cursor nem histórico. */
  const compartimentoDoModo = useRef<Compartment | null>(null);
  if (!compartimentoDoModo.current) compartimentoDoModo.current = new Compartment();
  const compartimento = compartimentoDoModo.current;

  useEffect(() => {
    const pai = alvo.current;
    if (!pai) return;

    const extensoes: Extension[] = [
      history(),
      keymap.of([
        ...ATALHOS_DA_BARRA.map(({ key, marca }) => ({
          key,
          run: (view: EditorView) => {
            aplicarNoEditor(view, escolha => alternarMarca(escolha, marca));
            return true;
          }
        })),
        ...defaultKeymap,
        ...historyKeymap
      ]),
      EditorView.lineWrapping,
      compartimento.of(campoAoVivo(modoDaMarcacao)),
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
    view.focus();

    pronto.current?.({
      escolha: () => {
        const atual = editor.current;
        if (!atual) return null;
        const { from, to } = atual.state.selection.main;
        return { texto: atual.state.doc.toString(), inicio: from, fim: to };
      },
      aplicar: regra => {
        const atual = editor.current;
        if (atual) aplicarNoEditor(atual, regra);
      },
      focar: () => editor.current?.focus()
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

  // A pessoa trocou o modo de mostrar os sinais: refaz as decorações sem tocar no texto.
  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    view.dispatch({ effects: compartimento.reconfigure(campoAoVivo(modoDaMarcacao)) });
  }, [modoDaMarcacao, compartimento]);

  return <div className="editor-ao-vivo" ref={alvo} data-habilitado={habilitado} />;
}
