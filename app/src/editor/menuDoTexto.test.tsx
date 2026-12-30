import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { acceptCompletion, startCompletion } from '@codemirror/autocomplete';
import { digitar, montarNaTela, textoDoEditor } from '../testes/editorNaTela';

afterEach(cleanup);

const nomes = () => screen.queryAllByRole('option').map(o => o.textContent);

describe('o menu "/"', () => {
  it('dada uma linha nova, quando digito "/" e o começo do nome, então o menu mostra só o que combina', async () => {
    montarNaTela('');
    digitar('/tar');
    await waitFor(() => expect(nomes()).toEqual(['Lista de tarefas- [ ]']));
  });

  it('dado o menu aberto, quando escolho Tabela, então ela entra no texto e o cursor vai para a primeira célula', async () => {
    const view = montarNaTela('');
    digitar('/tabela');
    await waitFor(() => expect(nomes()).toHaveLength(1));
    // A lista só aceita a escolha um instante depois de abrir, para um Enter apressado não escolher sem querer.
    await waitFor(() => {
      let aceitou = false;
      act(() => { aceitou = acceptCompletion(view); });
      expect(aceitou).toBe(true);
    });
    expect(textoDoEditor()).toBe('|  |  |\n| --- | --- |\n|  |  |\n');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Cabeçalho, coluna 1' }));
  });

  it.each(['e/ou', '```\n/', '| a |\n|---|\n| /'])('dado "%s", quando peço o menu, então ele não abre', async texto => {
    const view = montarNaTela(texto);
    act(() => view.dispatch({ selection: { anchor: texto.length } }));
    act(() => { startCompletion(view); });
    await new Promise(pronto => setTimeout(pronto, 150));
    expect(nomes()).toEqual([]);
  });
});

describe('os emojis', () => {
  it('dado ":" e o começo do nome, então a lista os mostra, e o escolhido entra no lugar do que escrevi', async () => {
    const view = montarNaTela('');
    digitar('oi :foguete');
    await waitFor(() => expect(nomes()[0]).toBe('🚀 foguete'), { timeout: 5000 });
    await waitFor(() => {
      let aceitou = false;
      act(() => { aceitou = acceptCompletion(view); });
      expect(aceitou).toBe(true);
    });
    expect(textoDoEditor()).toBe('oi 🚀');
  });

  it('dado ":" com uma letra só, então nada abre', async () => {
    montarNaTela('');
    digitar('nota :a');
    await new Promise(pronto => setTimeout(pronto, 150));
    expect(nomes()).toEqual([]);
  });
});
