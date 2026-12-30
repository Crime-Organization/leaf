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

  it('quando a barra aparece, então só o negrito, o itálico e o riscado ficam à vista, e o resto nos três pontinhos, com o atalho', async () => {
    const view = montarNaTela('um texto');
    await act(async () => {});
    act(() => view.dispatch({ selection: { anchor: 3, head: 8 } }));
    await waitFor(() => expect(barra()).not.toBeNull());
    const botoes = within(barra()!).getAllByRole('button');
    expect(botoes.map(b => b.getAttribute('aria-label'))).toEqual(['Negrito (Ctrl+B)', 'Itálico (Ctrl+I)', 'Riscado (Ctrl+Shift+X)', 'Mais opções']);

    const opcoes = document.getElementById(botoes[3].getAttribute('popovertarget')!)!;
    expect(opcoes.querySelectorAll('button')).toHaveLength(13);
    expect(opcoes.textContent).toContain('Marca-textoCtrl+Shift+H');
    fireEvent.click(opcoes.querySelector('[aria-label^="Marca-texto"]')!);
    expect(textoDoEditor()).toBe('um ==texto==');
  });

  it.each([
    ['2', '@', 50, '## um texto'],
    ['8', '*', 56, '- um texto'],
    ['7', '&', 55, '1. um texto'],
    ['9', '(', 57, '- [ ] um texto']
  ])('dado o cursor numa linha, quando aperto Ctrl+Shift+%s, então ela muda como no botão', async (_numero, key, keyCode, esperado) => {
    const view = montarNaTela('um texto');
    await act(async () => {});
    fireEvent.keyDown(view.contentDOM, { key, keyCode, ctrlKey: true, shiftKey: true });
    expect(textoDoEditor()).toBe(esperado);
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
