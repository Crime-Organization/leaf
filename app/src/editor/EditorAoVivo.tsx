// O editor ao vivo do Leaf: o texto continua sendo Markdown puro; a regra de `regras/aoVivo.ts` diz o que esconder,
// o que destacar e o que desenhar no lugar dos sinais, e aqui isso vira decoração do CodeMirror.
//
// Esta é a primeira versão da tela. Ainda faltam, em relação ao SEMPER:
//   - o cursor pular os sinais escondidos com as setas e o Backspace não desmanchar a formatação (`soEscondido`, `apagar`);
//   - a barra de formatação e os atalhos Ctrl+B / Ctrl+I (`formatacao.ts`);
//   - a leitura formatada sem edição (`TextoFormatado`).
// A regra já está aqui inteira: é ela que manda, não esta tela.
import { EditorState, StateField, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { useEffect, useRef } from 'react';
import { linhasAoVivo, marcacoesAoVivo, tomaOLugar, type LinhaAoVivo, type Marcacao, type MarcacaoDo, type TipoDaMarcacao, type Troca } from '../regras/aoVivo';
import type { Marca } from '../regras/formatacao';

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

function montar(texto: string): AoVivo {
  const linhas = linhasAoVivo(texto);
  const todas: Range<Decoration>[] = [];
  const atomicas: Range<Decoration>[] = [];
  for (const m of marcacoesAoVivo(linhas)) {
    // Um trecho vazio (que a regra não desenha) não vira decoração: o CodeMirror recusa intervalo vazio em "replace".
    if (m.tipo !== 'linha' && m.inicio === m.fim) continue;
    const faixa = decoracao(m);
    todas.push(faixa);
    if (tomaOLugar(m) && m.tipo !== 'linha') atomicas.push(faixa);
  }
  return { linhas, todas: Decoration.set(todas, true), atomicas: Decoration.set(atomicas, true) };
}

/** As linhas lidas do texto, refeitas só quando ele muda: o desenho, as teclas e a escrita leem daqui. */
const aoVivo = StateField.define<AoVivo>({
  create: s => montar(s.doc.toString()),
  update: (valor, tr) => (tr.docChanged ? montar(tr.newDoc.toString()) : valor),
  provide: f => [
    EditorView.decorations.from(f, v => v.todas),
    EditorView.atomicRanges.of(view => view.state.field(f).atomicas)
  ]
});

interface Props {
  /** O texto do documento. Mudar por fora troca o conteúdo do editor. */
  texto: string;
  /** Chamado a cada tecla, com o texto inteiro já alterado. */
  aoMudar: (texto: string) => void;
  /** Falso enquanto o documento não está pronto para ser editado. */
  habilitado?: boolean;
}

export function EditorAoVivo({ texto, aoMudar, habilitado = true }: Props) {
  const alvo = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const mudar = useRef(aoMudar);
  mudar.current = aoMudar;

  useEffect(() => {
    const pai = alvo.current;
    if (!pai) return;

    const extensoes: Extension[] = [
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.lineWrapping,
      aoVivo,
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
