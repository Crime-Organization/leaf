import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { montarNaTela, textoDoEditor } from '../testes/editorNaTela';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const barra = () => screen.queryByRole('toolbar', { name: 'Formatação do trecho escolhido' });

describe('a barra junto do trecho escolhido', () => {
  it('quando escolho um trecho, então ela aparece e formata o trecho; sem trecho, ela some', async () => {
    const view = montarNaTela('um texto');
    await act(async () => {});   // o editor só sabe do foco um instante depois
    expect(barra()).toBeNull();

    act(() => view.dispatch({ selection: { anchor: 3, head: 8 } }));
    await waitFor(() => expect(barra()).not.toBeNull());
    fireEvent.click(within(barra()!).getByRole('button', { name: 'Negrito (Ctrl+B)' }));
    expect(textoDoEditor()).toBe('um **texto**');

    act(() => view.dispatch({ selection: { anchor: 0 } }));
    await waitFor(() => expect(barra()).toBeNull());
  });

  it('dado o celular, quando escolho um trecho, então ela não aparece por cima do menu do aparelho', async () => {
    vi.stubGlobal('matchMedia', (consulta: string) =>
      Object.assign(new EventTarget(), { matches: consulta === '(pointer: coarse)', addListener: () => {}, removeListener: () => {} })
    );
    const view = montarNaTela('um texto');
    await act(async () => {});   // o editor só sabe do foco um instante depois
    act(() => view.dispatch({ selection: { anchor: 3, head: 8 } }));
    await act(() => new Promise(pronto => setTimeout(pronto, 50)));
    expect(barra()).toBeNull();
  });
});
