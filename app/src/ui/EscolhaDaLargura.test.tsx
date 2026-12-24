import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { guardarLargura, larguraGuardada } from '../arquivos/preferencias';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const opcao = (nome: string) => screen.getByRole<HTMLInputElement>('radio', { name: nome, hidden: true });

describe('a largura do texto', () => {
  it('dada a primeira vez, então a largura é a normal', () => {
    render(<App />);
    expect(opcao('Normal').checked).toBe(true);
  });

  it('dada outra largura, quando a escolho e abro o Leaf de novo, então ela continua', () => {
    const { container } = render(<App />);
    fireEvent.click(opcao('Larga'));
    expect(container.querySelector('[data-largura="larga"]')).not.toBeNull();
    cleanup();
    render(<App />);
    expect(opcao('Larga').checked).toBe(true);
  });

  it('dado um valor guardado que não existe mais, então vale a normal', () => {
    localStorage.setItem('leaf-largura', 'gigante');
    expect(larguraGuardada()).toBe('normal');
  });

  it('dado um navegador que não deixa guardar, então nada quebra e vale a normal', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('negado'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('negado'); });
    expect(() => guardarLargura('larga')).not.toThrow();
    expect(larguraGuardada()).toBe('normal');
  });
});
