import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

afterEach(() => {
  cleanup();
  localStorage.clear();   // cada teste abre o Leaf pela primeira vez
  vi.unstubAllGlobals();
});

/** Os pedaços da coluna, na ordem em que aparecem na tela. */
function pedacosDaColuna(container: HTMLElement): string[] {
  const coluna = container.querySelector('.coluna');
  if (!coluna) throw new Error('A coluna não foi desenhada.');
  return Array.from(coluna.children).map(elemento => elemento.className);
}

describe('a diagramação da tela', () => {
  it('dado o computador, quando a tela aparece, então há só o título e o texto', () => {
    const { container } = render(<App />);

    expect(pedacosDaColuna(container)).toEqual(['titulo', 'editor-ao-vivo']);
  });

  it('dada uma tela de toque, então o título vem antes da barra de formatação, e a barra antes do texto', () => {
    vi.stubGlobal('matchMedia', (consulta: string) =>
      Object.assign(new EventTarget(), { matches: consulta === '(pointer: coarse)', addListener: () => {}, removeListener: () => {} })
    );
    const { container } = render(<App />);

    expect(pedacosDaColuna(container)).toEqual(['titulo', 'barra', 'editor-ao-vivo']);
  });

  it('quando a tela aparece, então o título é um campo grande, sem moldura, já com o nome do documento', () => {
    render(<App />);

    const titulo = screen.getByRole('textbox', { name: 'Título do documento' });
    expect((titulo as HTMLInputElement).value).toBe('Bem-vindo ao Leaf');
    expect(titulo.className).toBe('titulo');
  });

  it('dado outro título, quando se escreve no campo, então ele muda sem mexer no texto', () => {
    render(<App />);
    const titulo = screen.getByRole('textbox', { name: 'Título do documento' }) as HTMLInputElement;
    const textoAntes = document.querySelector('.cm-content')?.textContent ?? '';

    fireEvent.change(titulo, { target: { value: 'Outro nome' } });

    expect(titulo.value).toBe('Outro nome');
    expect(document.querySelector('.cm-content')?.textContent).toBe(textoAntes);
  });

  it('quando a tela aparece, então a marca do aplicativo continua no alto, e o título não está lá', () => {
    const { container } = render(<App />);

    const topo = container.querySelector('.topo');
    expect(within(topo as HTMLElement).getByRole('img', { name: 'Leaf' })).toBeTruthy();
    expect(topo?.querySelector('.titulo')).toBeNull();
  });
});
