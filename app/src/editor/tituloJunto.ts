// O Ctrl+Shift+A: o título fica fora do editor, mas pode ser escolhido junto com o texto. Copiar o leva, apagar ou escrever por
// cima o apaga, e o Ctrl+Z o traz de volta.
import { invertedEffects, selectAll } from '@codemirror/commands';
import { EditorState, StateEffect, StateField, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

const escolherComTitulo = StateEffect.define<null>();
const trocarTitulo = StateEffect.define<{ de: string; para: string }>();
/** O que, com tudo escolhido, tira o que está escolhido. */
const TIRAM = ['delete', 'input.type', 'input.paste'];

/** Se o título está escolhido junto com o texto. */
const junto = StateField.define<boolean>({
  create: () => false,
  update: (valor, tr) => tr.effects.some(e => e.is(escolherComTitulo)) || (valor && !tr.selection && !tr.docChanged),
  provide: campo => EditorView.editorAttributes.from(campo, (sim): Record<string, string> => (sim ? { class: 'com-titulo' } : {}))
});
export const tituloEscolhido = (state: EditorState) => state.field(junto, false) ?? false;

export function escolherTudo(view: EditorView, comTitulo: boolean) {
  selectAll(view);
  if (comTitulo) view.dispatch({ effects: escolherComTitulo.of(null) });
  view.focus();
}

export const tituloJunto = (ler: () => string, mudar: (titulo: string) => void): Extension => [
  junto,
  invertedEffects.of(tr => tr.effects.filter(e => e.is(trocarTitulo)).map(({ value: { de, para } }) => trocarTitulo.of({ de: para, para: de }))),
  EditorState.transactionExtender.of(tr =>
    tituloEscolhido(tr.startState) && tr.docChanged && TIRAM.some(evento => tr.isUserEvent(evento))
      ? { effects: trocarTitulo.of({ de: ler(), para: '' }) }
      : null
  ),
  EditorView.updateListener.of(({ transactions }) => {
    for (const { effects } of transactions) for (const e of effects) if (e.is(trocarTitulo)) mudar(e.value.para);
  })
];
