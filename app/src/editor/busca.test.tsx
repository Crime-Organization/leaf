import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { apiDoEditor, montarNaTela, textoDoEditor } from '../testes/editorNaTela';

afterEach(cleanup);

function trocarTudo(de: string, por: string) {
  act(() => apiDoEditor().localizar());
  fireEvent.change(screen.getByRole('textbox', { name: 'Localizar' }), { target: { value: de } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Substituir por' }), { target: { value: por } });
  fireEvent.click(screen.getByRole('button', { name: 'Substituir tudo' }));
}

describe('localizar e substituir', () => {
  it('dado um texto, quando substituo tudo, então troca cada trecho, sem ligar para maiúscula', () => {
    montarNaTela('Réu e réu, o **réu**.');
    trocarTudo('réu', 'autor');
    expect(textoDoEditor()).toBe('autor e autor, o **autor**.');
  });

  it('dados sinais escondidos, quando substituo "-", então só muda o traço que se vê', () => {
    montarNaTela('- um - dois\n\n---\n\n| a-b |\n| --- |\n| c |');
    trocarTudo('-', '+');
    expect(textoDoEditor()).toBe('- um + dois\n\n---\n\n| a+b |\n| --- |\n| c |');
  });

  it('dada uma "\\" no que procuro, então ela vale como letra', () => {
    montarNaTela('pasta\\nova');
    trocarTudo('\\n', '/n');
    expect(textoDoEditor()).toBe('pasta/nova');
  });
});
