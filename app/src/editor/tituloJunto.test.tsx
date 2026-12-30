import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { undo } from '@codemirror/commands';
import App from '../App';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const titulo = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Título do documento' });
const tecla = (onde: Element, key: string, mais: object = {}) => fireEvent.keyDown(onde, { key, ctrlKey: true, ...mais });
const escolhido = () => { const { from, to } = editorNaTela().state.selection.main; return [from, to]; };

/** Um documento novo, com título e texto. */
function abrirAta() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Novo documento' }));
  fireEvent.change(titulo(), { target: { value: 'Ata' } });
  act(() => editorNaTela().focus());
  digitar('um\ndois');
}

describe('escolher tudo', () => {
  it('dado o foco fora do texto, quando aperto Ctrl+A, então só o texto fica escolhido', () => {
    abrirAta();
    expect(tecla(document.body, 'a')).toBe(false);   // a página inteira não é escolhida
    expect(escolhido()).toEqual([0, 7]);
    digitar('x');
    expect([titulo().value, textoDoEditor()]).toEqual(['Ata', 'x']);
  });

  it('dado o cursor no título, quando aperto Ctrl+A, então o atalho é do campo', () => {
    abrirAta();
    expect(tecla(titulo(), 'a')).toBe(true);
  });

  it('dado Ctrl+Shift+A, quando escrevo por cima, então o título sai junto, e desfazer traz os dois', () => {
    abrirAta();
    tecla(titulo(), 'A', { shiftKey: true });
    expect(escolhido()).toEqual([0, 7]);
    digitar('x');
    expect([titulo().value, textoDoEditor()]).toEqual(['', 'x']);
    act(() => { undo(editorNaTela()); });
    expect([titulo().value, textoDoEditor()]).toEqual(['Ata', 'um\ndois']);
  });

  it('dado Ctrl+Shift+A, quando mexo o cursor e escrevo, então o título fica', () => {
    abrirAta();
    tecla(titulo(), 'A', { shiftKey: true });
    act(() => editorNaTela().dispatch({ selection: { anchor: 0 } }));
    digitar('x');
    expect([titulo().value, textoDoEditor()]).toEqual(['Ata', 'xum\ndois']);
  });
});

describe('o clique abaixo da última linha', () => {
  const clicarEmbaixo = () => fireEvent.mouseDown(editorNaTela().contentDOM, { clientY: 10_000, button: 0 });

  it('dada a última linha escrita, então uma nova é criada, com o cursor nela', () => {
    abrirAta();
    clicarEmbaixo();
    expect(textoDoEditor()).toBe('um\ndois\n');
    expect(escolhido()).toEqual([8, 8]);
  });

  it('dada a última linha já vazia, então nada é criado', () => {
    abrirAta();
    clicarEmbaixo();
    clicarEmbaixo();
    expect(textoDoEditor()).toBe('um\ndois\n');
  });
});
