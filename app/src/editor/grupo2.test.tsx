// O marca-texto, os títulos 4 a 6, as caixas e as notas de rodapé, como aparecem e se usam no editor.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { digitar, editorNaTela, montarNaTela, textoDoEditor } from '../testes/editorNaTela';

afterEach(cleanup);

const cursorEm = (posicao: number) => act(() => editorNaTela().dispatch({ selection: { anchor: posicao } }));
const barra = () => within(screen.getByRole('toolbar', { name: 'Formatação do texto' }));
const naTela = () => editorNaTela().contentDOM.textContent;

describe('na tela', () => {
  it('dado um texto com tudo, então os sinais somem e o texto guardado é o mesmo', () => {
    const texto = 'a ==b==\n#### c\n> [!TIP]\n> d\n\ne[^1]\n\n[^1]: f';
    montarNaTela(texto);
    expect(naTela()).toBe('a bcDicade11f');
    expect(screen.getByRole('img', { name: 'Título 4' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Caixa de destaque: Dica' })).toBeTruthy();
    expect(textoDoEditor()).toBe(texto);
  });

  it('dada uma nota, quando clico no número, então o cursor vai para a nota, e o número dela volta ao texto', () => {
    const texto = 'réu[^1] citado\n\n[^1]: a lei';
    const view = montarNaTela(texto);
    const chamada = screen.getByRole('doc-noteref', { name: 'Nota de rodapé 1' });
    expect(chamada.title).toBe('a lei');
    fireEvent.mouseDown(chamada);
    expect(view.state.selection.main.head).toBe(texto.indexOf('a lei'));
    fireEvent.mouseDown(screen.getByRole('doc-backlink'));
    expect(view.state.selection.main.head).toBe('réu[^1]'.length);
  });
});

describe('os botões', () => {
  it('dado o cursor parado, quando aperto Marca-texto e digito, então o que entra fica marcado', () => {
    montarNaTela('a ');
    cursorEm(2);
    fireEvent.click(barra().getByRole('button', { name: 'Marca-texto (Ctrl+Shift+H)' }));
    digitar('bc');
    expect(textoDoEditor()).toBe('a ==bc==');
  });

  it('dado um trecho escolhido, quando aperto Riscado, então ele fica riscado', () => {
    const view = montarNaTela('um prazo');
    act(() => view.dispatch({ selection: { anchor: 3, head: 8 } }));
    fireEvent.click(barra().getByRole('button', { name: 'Riscado (Ctrl+Shift+X)' }));
    expect(textoDoEditor()).toBe('um ~~prazo~~');
  });

  it('dado o cursor numa palavra, quando aperto Nota de rodapé, então escrevo a nota em seguida', () => {
    montarNaTela('réu');
    cursorEm(3);
    fireEvent.click(barra().getByRole('button', { name: 'Nota de rodapé (Ctrl+Shift+F)' }));
    digitar('a lei');
    expect(textoDoEditor()).toBe('réu[^1]\n\n[^1]: a lei');
  });
});

describe('as teclas', () => {
  const apertar = (key: string) => fireEvent.keyDown(editorNaTela().contentDOM, { key });

  it('dada uma caixa sem título, quando aperto Enter no fim dela, então a linha nova continua na caixa', () => {
    montarNaTela('> [!NOTE]');
    cursorEm(9);
    apertar('Enter');
    digitar('a');
    expect(textoDoEditor()).toBe('> [!NOTE]\n> a');
  });

  it('dado o cursor na beirada de uma caixa, quando aperto Backspace, então ela vira citação', () => {
    montarNaTela('> [!NOTE] a');
    cursorEm(0);
    apertar('Backspace');
    expect(textoDoEditor()).toBe('> a');
  });

  it('dado um trecho marcado, quando apago a última letra dele, então não sobram sinais', () => {
    montarNaTela('a ==b==');
    cursorEm(7);
    apertar('Backspace');
    expect(textoDoEditor()).toBe('a ');
  });
});
