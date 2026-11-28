import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { EditorAoVivo } from './EditorAoVivo';

afterEach(cleanup);

const semMudanca = () => {};

describe('EditorAoVivo', () => {
  it('dado um título em Markdown, quando o editor aparece, então a linha vira título com a marcação escondida', () => {
    const { container } = render(<EditorAoVivo texto={'# Olá'} aoMudar={semMudanca} />);

    const linha = container.querySelector('.ao-vivo-linha-titulo-1');
    expect(linha).not.toBeNull();
    // O "# " não aparece como letra: sobra só o texto do título.
    expect(linha?.textContent).toBe('Olá');
  });

  it('dado um trecho em negrito, quando o editor aparece, então os asteriscos somem e o texto fica destacado', () => {
    const { container } = render(<EditorAoVivo texto={'um **forte** texto'} aoMudar={semMudanca} />);

    const destaque = container.querySelector('.ao-vivo-negrito');
    expect(destaque).not.toBeNull();
    expect(destaque?.textContent).toBe('forte');
  });

  it('dado um item de lista de tarefas, quando o editor aparece, então há uma caixinha marcada clicável', () => {
    const { container } = render(<EditorAoVivo texto={'- [x] pronta\n- [ ] pendente'} aoMudar={semMudanca} />);

    const caixinhas = container.querySelectorAll<HTMLInputElement>('.ao-vivo-caixinha');
    expect(caixinhas).toHaveLength(2);
    expect(caixinhas[0].checked).toBe(true);
    expect(caixinhas[1].checked).toBe(false);
  });

  it('dado um item de lista, quando o editor aparece, então a bolinha toma o lugar do marcador', () => {
    const { container } = render(<EditorAoVivo texto={'- um item'} aoMudar={semMudanca} />);

    const linha = container.querySelector('.ao-vivo-linha-lista');
    expect(linha).not.toBeNull();
    expect(container.querySelector('.ao-vivo-marcador')).not.toBeNull();
    expect(linha?.textContent).toBe('um item');
  });

  it('dado um texto sem formatação, quando o editor aparece, então não há título nem destaque', () => {
    const { container } = render(<EditorAoVivo texto={'só palavras comuns aqui'} aoMudar={semMudanca} />);

    expect(container.querySelector('.ao-vivo-negrito')).toBeNull();
    expect(container.querySelector('.ao-vivo-linha-titulo-1')).toBeNull();
    expect(container.querySelector('.cm-content')?.textContent).toContain('só palavras comuns aqui');
  });

  describe('no modo suave (os sinais à vista)', () => {
    it('dado um título, então o "#" fica apagado na linha, e a linha continua sendo título', () => {
      const { container } = render(<EditorAoVivo texto={'# Olá'} aoMudar={semMudanca} modoDaMarcacao="suave" />);

      expect(container.querySelector('.ao-vivo-linha-titulo-1')).not.toBeNull();
      expect(container.querySelector('.ao-vivo-suave')).not.toBeNull();
      // O sinal continua sendo texto de verdade: é o que deixa apagar e escrever em cima dele.
      expect(container.querySelector('.ao-vivo-linha-titulo-1')?.textContent).toBe('# Olá');
    });

    it('dado um trecho em negrito, então os asteriscos aparecem apagados em volta do texto', () => {
      const { container } = render(<EditorAoVivo texto={'um **forte** texto'} aoMudar={semMudanca} modoDaMarcacao="suave" />);

      expect(container.querySelector('.ao-vivo-negrito')).not.toBeNull();
      expect(container.querySelector('.cm-content')?.textContent).toBe('um **forte** texto');
    });

    it('dado um item de lista, então o "-" aparece no lugar da bolinha', () => {
      const { container } = render(<EditorAoVivo texto={'- um item'} aoMudar={semMudanca} modoDaMarcacao="suave" />);

      expect(container.querySelector('.ao-vivo-marcador')).toBeNull();
      expect(container.querySelector('.cm-content')?.textContent).toContain('- um item');
    });

    it('dado um item de tarefa, então os colchetes aparecem no lugar da caixinha', () => {
      const { container } = render(<EditorAoVivo texto={'- [x] pronta'} aoMudar={semMudanca} modoDaMarcacao="suave" />);

      expect(container.querySelector('.ao-vivo-caixinha')).toBeNull();
      expect(container.querySelector('.cm-content')?.textContent).toContain('[x]');
    });

    it('dado o modo escondido de novo, então os sinais voltam a sumir', () => {
      const { container, rerender } = render(<EditorAoVivo texto={'# Olá'} aoMudar={semMudanca} modoDaMarcacao="suave" />);
      expect(container.querySelector('.ao-vivo-suave')).not.toBeNull();

      rerender(<EditorAoVivo texto={'# Olá'} aoMudar={semMudanca} modoDaMarcacao="escondida" />);

      expect(container.querySelector('.ao-vivo-suave')).toBeNull();
      expect(container.querySelector('.ao-vivo-linha-titulo-1')?.textContent).toBe('Olá');
    });
  });
});
