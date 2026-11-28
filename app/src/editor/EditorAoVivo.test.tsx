import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { EditorAoVivo, type ApiDoEditor } from './EditorAoVivo';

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

  describe('a margem à esquerda', () => {
    /** Monta o editor com um texto e devolve a api, para o teste mandar o cursor. */
    function montar(texto: string) {
      let api: ApiDoEditor | null = null;
      let ultimo = texto;
      const resultado = render(
        <EditorAoVivo
          texto={texto}
          aoMudar={novo => {
            ultimo = novo;
          }}
          aoPronto={pronta => {
            api = pronta;
          }}
        />
      );
      return {
        ...resultado,
        api: () => api as unknown as ApiDoEditor,
        textoAtual: () => ultimo,
        conteudo: () => resultado.container.querySelector('.cm-content') as HTMLElement
      };
    }

    it('dado o cursor no meio de um título, então o sinal fica escondido', () => {
      const { container, api } = montar('# Olá');
      act(() => api().irPara(4));

      expect(container.querySelector('.ao-vivo-na-margem')).toBeNull();
      expect(container.querySelector('.ao-vivo-linha-titulo-1')?.textContent).toBe('Olá');
    });

    it('dado o cursor na beirada esquerda de um título, então o "#" aparece na margem', () => {
      const { container, api } = montar('# Olá');
      act(() => api().irPara(0));

      const margem = container.querySelector('.ao-vivo-na-margem');
      expect(margem).not.toBeNull();
      expect(margem?.textContent).toBe('# ');
    });

    it('dado o cursor na beirada esquerda de uma lista, então o "-" aparece na margem', () => {
      const { container, api } = montar('- um item');
      act(() => api().irPara(0));

      expect(container.querySelector('.ao-vivo-na-margem')?.textContent).toBe('- ');
    });

    it('dado o cursor na beirada esquerda de uma tarefa, então os colchetes aparecem na margem', () => {
      const { container, api } = montar('- [ ] uma tarefa');
      act(() => api().irPara(0));

      expect(container.querySelector('.ao-vivo-na-margem')?.textContent).toBe('- [ ] ');
    });

    it('dado o cursor na beirada esquerda de uma citação, então o ">" aparece na margem', () => {
      const { container, api } = montar('> citado');
      act(() => api().irPara(0));

      expect(container.querySelector('.ao-vivo-na-margem')?.textContent).toBe('> ');
    });

    it('dado o cursor dentro do sinal revelado, então ele continua na margem', () => {
      const { container, api } = montar('# Olá');
      act(() => api().irPara(1));

      expect(container.querySelector('.ao-vivo-na-margem')?.textContent).toBe('# ');
    });

    it('dado o sinal na margem, quando o cursor sai para o texto, então ele volta a ficar escondido', () => {
      const { container, api } = montar('# Olá');
      act(() => api().irPara(0));
      expect(container.querySelector('.ao-vivo-na-margem')).not.toBeNull();

      act(() => api().irPara(5));

      expect(container.querySelector('.ao-vivo-na-margem')).toBeNull();
    });

    it('dado o cursor na beirada de um título, quando aperto Backspace, então o "#" sai e o texto não junta com a linha de cima', () => {
      const { api, conteudo, textoAtual } = montar('acima\n# Olá');

      // O cursor vai para o começo da segunda linha.
      act(() => api().irPara(6));
      expect(textoAtual()).toBe('acima\n# Olá');

      fireEvent.keyDown(conteudo(), { key: 'Backspace' });

      expect(textoAtual()).toBe('acima\n Olá');
    });
  });
});
