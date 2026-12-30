import { cleanup, fireEvent } from '@testing-library/react';
import { redo, undo } from '@codemirror/commands';
import { foldable, foldedRanges, foldEffect } from '@codemirror/language';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { editorNaTela, montarNaTela, textoDoEditor } from '../testes/editorNaTela';

const escondidos = () => {
  const { state } = editorNaTela();
  const trechos: string[] = [];
  foldedRanges(state).between(0, state.doc.length, (de, ate) => { trechos.push(state.sliceDoc(de, ate)); });
  return trechos;
};
const cursorEm = (p: number) => act(() => editorNaTela().dispatch({ selection: { anchor: p } }));
const tecla = (key: string, code: number, mais = {}) =>
  act(() => { fireEvent.keyDown(editorNaTela().contentDOM, { key, keyCode: code, ...mais }); });
/** Sem layout, o jsdom não separa as linhas para o "recolher tudo" do CodeMirror: aqui, linha por linha. */
const recolherTudo = () => act(() => {
  const { state } = editorNaTela();
  const secoes = Array.from({ length: state.doc.lines }, (_, i) => state.doc.line(i + 1)).map(l => foldable(state, l.from, l.to));
  editorNaTela().dispatch({ effects: secoes.flatMap(s => (s ? [foldEffect.of(s)] : [])) });
});

afterEach(cleanup);

describe('os blocos na tela', () => {
  it('dado o cursor num parágrafo, quando aperto Alt+↓ e Alt+↑, então ele desce e sobe com o cursor', () => {
    montarNaTela('um\n\ndois\n\ntrês');
    cursorEm(1);
    tecla('ArrowDown', 40, { altKey: true });
    expect(textoDoEditor()).toBe('dois\n\num\n\ntrês');
    expect(editorNaTela().state.selection.main.head).toBe(7);
    tecla('ArrowUp', 38, { altKey: true });
    expect(textoDoEditor()).toBe('um\n\ndois\n\ntrês');
  });

  it('dada uma seção recolhida, quando ela muda de lugar, então vai inteira, continua recolhida e nada mais se esconde', () => {
    montarNaTela('um.\n\n# A\na.\n\n# B\nb.\n\n# C\nc.');
    recolherTudo();
    expect(escondidos()).toEqual(['\na.', '\nb.', '\nc.']);
    cursorEm(7);
    tecla('ArrowUp', 38, { altKey: true });
    expect(textoDoEditor()).toBe('# A\na.\n\num.\n\n# B\nb.\n\n# C\nc.');
    expect(escondidos()).toEqual(['\na.', '\nb.', '\nc.']);
    act(() => { undo(editorNaTela()); });
    expect(textoDoEditor()).toBe('um.\n\n# A\na.\n\n# B\nb.\n\n# C\nc.');
    expect(['\na.', '\nb.', '\nc.']).toEqual(expect.arrayContaining(escondidos()));
    act(() => { redo(editorNaTela()); });
    expect(['\na.', '\nb.', '\nc.']).toEqual(expect.arrayContaining(escondidos()));
  });

  it('dado um título recolhido, quando dou Enter no fim dele, então a seção se abre', () => {
    montarNaTela('# A\na.');
    recolherTudo();
    cursorEm(3);
    tecla('Enter', 13);
    expect(escondidos()).toEqual([]);
  });
});
