import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorAoVivo, type ApiDoEditor } from './EditorAoVivo';

afterEach(cleanup);

const semMudanca = () => {};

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

  describe('os sinais com dois cliques', () => {
    const linhas = (container: HTMLElement) => Array.from(container.querySelectorAll('.cm-line'), linha => linha.textContent);

    /** Escolhe a palavra, como os dois cliques fazem, e avisa o editor deles. */
    async function doisCliques(tela: ReturnType<typeof montar>, inicio: number, fim: number) {
      await act(async () => {});   // o editor só sabe do foco um instante depois
      act(() => tela.api().irPara(inicio, fim));
      fireEvent.doubleClick(tela.conteudo());
    }

    it.each([
      ['título', '## Olá mundo', 3, 6],
      ['lista', '- um item', 2, 4],
      ['tarefa', '- [ ] uma tarefa', 6, 9],
      ['citação', '> citado aqui', 2, 8],
      ['negrito', 'um **forte** texto', 5, 10],
      ['riscado e marca-texto', '~~um~~ ==dois==', 2, 4]
    ])('dada uma linha de %s, quando dou dois cliques numa palavra, então os sinais aparecem no lugar e a palavra continua escolhida', async (_tipo, texto, inicio, fim) => {
      const tela = montar(texto);
      expect(linhas(tela.container)).not.toEqual([texto]);

      await doisCliques(tela, inicio, fim);

      expect(linhas(tela.container)).toEqual([texto]);
      expect(tela.api().escolha()).toMatchObject({ inicio, fim });
    });

    it('dado um clique só, em qualquer ponto da linha, então os sinais continuam escondidos', async () => {
      const { container, api } = montar('## Olá');
      await act(async () => {});
      for (const posicao of [0, 1, 3, 6]) {
        act(() => api().irPara(posicao));
        expect(linhas(container)).toEqual(['Olá']);
      }
    });

    it('dados os sinais à vista, quando o cursor vai para outra linha, então eles somem', async () => {
      const tela = montar('## Olá\n- um');
      await doisCliques(tela, 3, 6);
      expect(linhas(tela.container)).toEqual(['## Olá', 'um']);

      act(() => tela.api().irPara(5));
      expect(linhas(tela.container)).toEqual(['## Olá', 'um']);
      act(() => tela.api().irPara(10));
      expect(linhas(tela.container)).toEqual(['Olá', 'um']);
    });

    it('dados os sinais à vista, quando aperto Esc, então eles somem', async () => {
      const tela = montar('## Olá');
      await doisCliques(tela, 3, 6);
      fireEvent.keyDown(tela.conteudo(), { key: 'Escape' });
      expect(linhas(tela.container)).toEqual(['Olá']);
    });

    it('dados os sinais à vista, quando apago um deles, então sai só ele, e a linha continua mostrando os outros', async () => {
      const tela = montar('acima\n## Olá');
      await doisCliques(tela, 9, 12);
      act(() => tela.api().irPara(8));
      fireEvent.keyDown(tela.conteudo(), { key: 'Backspace' });
      expect(tela.textoAtual()).toBe('acima\n# Olá');
      expect(linhas(tela.container)).toEqual(['acima', '# Olá']);
    });

    it('dados os sinais à vista, quando aperto Backspace no começo do texto, então a linha perde a formatação', async () => {
      const tela = montar('acima\n## Olá');
      await doisCliques(tela, 9, 12);
      act(() => tela.api().irPara(9));
      fireEvent.keyDown(tela.conteudo(), { key: 'Backspace' });
      expect(tela.textoAtual()).toBe('acima\nOlá');
    });
  });

  describe('o começo escondido da linha', () => {
    it('quando o cursor iria para antes dele, então fica no começo do texto', () => {
      const { api } = montar('acima\n## Olá');
      act(() => api().irPara(6));
      expect(api().escolha()?.inicio).toBe(9);
    });

    it('dado o cursor no começo do texto, quando aperto a seta para a esquerda, então ele sobe para o fim da linha de cima', () => {
      const { api, conteudo } = montar('acima\n## Olá');
      act(() => api().irPara(9));
      fireEvent.keyDown(conteudo(), { key: 'ArrowLeft' });
      expect(api().escolha()?.inicio).toBe(5);
    });

    it('dado o cursor no começo do texto de um título, quando aperto Enter, então a linha nova entra acima dele', () => {
      const { api, conteudo, textoAtual } = montar('## Olá');
      act(() => api().irPara(3));
      fireEvent.keyDown(conteudo(), { key: 'Enter' });
      expect(textoAtual()).toBe('\n## Olá');
      expect(api().escolha()?.inicio).toBe(4);
    });
  });

  describe('o Enter na lista', () => {
    it.each([
      ['bolinha', '- um', '- um\n- '],
      ['número', '1. um', '1. um\n2. '],
      ['tarefa', '- [x] um', '- [x] um\n- [ ] ']
    ])('dado um item com %s, quando aperto Enter no fim, então a linha nova continua a lista', (_tipo, texto, esperado) => {
      const { api, conteudo, textoAtual } = montar(texto);
      act(() => api().irPara(texto.length));

      fireEvent.keyDown(conteudo(), { key: 'Enter' });

      expect(textoAtual()).toBe(esperado);
      expect(api().escolha()?.inicio).toBe(esperado.length);
    });

    it.each(['- ', '1. ', '- [ ] '])('dado o item vazio "%s", quando aperto Enter, então a linha sai da lista', vazio => {
      const { api, conteudo, textoAtual } = montar(`- um\n${vazio}`);
      act(() => api().irPara(`- um\n${vazio}`.length));

      fireEvent.keyDown(conteudo(), { key: 'Enter' });

      expect(textoAtual()).toBe('- um\n');
    });

    it.each([
      ['texto comum', 'um **forte**', 'um **forte**\n'],
      ['item de lista', '- um **forte**', '- um **forte**\n- ']
    ])('dado o cursor no fim do negrito, antes do sinal que fecha, num %s, quando aperto Enter, então o negrito fica inteiro', (_tipo, texto, esperado) => {
      const { api, conteudo, textoAtual } = montar(texto);
      act(() => api().irPara(texto.length - 2));

      fireEvent.keyDown(conteudo(), { key: 'Enter' });

      expect(textoAtual()).toBe(esperado);
    });

    it('dado o cursor no começo de um item, quando aperto Enter, então entra um item vazio antes dele', () => {
      const { api, conteudo, textoAtual } = montar('- um');
      act(() => api().irPara(0));

      fireEvent.keyDown(conteudo(), { key: 'Enter' });

      expect(textoAtual()).toBe('- \n- um');
    });
  });

  describe('apagar ao lado de um sinal escondido', () => {
    it.each([
      ['negrito', 'um **forte**', 'um **fort**'],
      ['itálico', 'um *leve*', 'um *lev*'],
      ['código', 'um `codigo`', 'um `codig`']
    ])('dado o cursor logo depois do %s, quando aperto Backspace, então sai a última letra e a formatação fica', (_tipo, texto, esperado) => {
      const { api, conteudo, textoAtual } = montar(texto);
      act(() => api().irPara(texto.length));

      fireEvent.keyDown(conteudo(), { key: 'Backspace' });

      expect(textoAtual()).toBe(esperado);
    });

    it('dado o cursor logo antes do negrito, quando aperto Delete, então sai a primeira letra e a formatação fica', () => {
      const { api, conteudo, textoAtual } = montar('um **forte**');
      act(() => api().irPara(3));

      fireEvent.keyDown(conteudo(), { key: 'Delete' });

      expect(textoAtual()).toBe('um **orte**');
    });

    it('dado o cursor no começo de um título, quando aperto Delete, então sai a primeira letra que se vê', () => {
      const { api, conteudo, textoAtual } = montar('## Olá');
      act(() => api().irPara(0));

      fireEvent.keyDown(conteudo(), { key: 'Delete' });

      expect(textoAtual()).toBe('## lá');
    });
  });

  describe('o clique no link', () => {
    afterEach(() => vi.restoreAllMocks());

    it('dado um link, quando dou Ctrl+clique, então ele abre numa aba nova sem acesso a esta', () => {
      const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
      montar('[site](https://exemplo.com/a)');

      fireEvent.mouseDown(screen.getByText('site'), { ctrlKey: true });

      expect(abrir).toHaveBeenCalledExactlyOnceWith('https://exemplo.com/a', '_blank', 'noopener,noreferrer');
    });

    it('dado um link com endereço perigoso, quando dou Ctrl+clique, então nada abre', () => {
      const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
      const { container } = montar('[site](javascript:alert(1))');

      expect(container.querySelector('[data-endereco]')).toBeNull();
      fireEvent.mouseDown(screen.getByText(/site/), { ctrlKey: true });

      expect(abrir).not.toHaveBeenCalled();
    });
  });

  describe('no celular', () => {
    // O jsdom não tem matchMedia; o CodeMirror também a usa, para saber da impressão, e registra um ouvinte nela.
    beforeEach(() =>
      vi.stubGlobal('matchMedia', (consulta: string) =>
        Object.assign(new EventTarget(), { matches: consulta === '(pointer: coarse)', addListener: () => {}, removeListener: () => {} })
      )
    );
    afterEach(() => vi.unstubAllGlobals());

    /** O texto de cada linha, como aparece na tela. */
    const linhasNaTela = (container: HTMLElement) => Array.from(container.querySelectorAll('.cm-line'), linha => linha.textContent);

    /** Toca numa posição do texto e espera a tela mostrar os sinais. */
    async function tocar(tela: ReturnType<typeof montar>, posicao: number) {
      act(() => tela.api().irPara(posicao));
      await waitFor(() => expect(tela.container.querySelector('.ao-vivo-sinal')).not.toBeNull());
    }

    it('quando o editor aparece, então nenhum sinal está à vista e o teclado não abre sozinho', () => {
      const { container, conteudo } = montar('# Olá\n- um **forte**');

      expect(linhasNaTela(container)).toEqual(['Olá', 'um forte']);
      expect(document.activeElement).not.toBe(conteudo());
    });

    it('quando toco numa linha e depois em outra, então só a tocada mostra os sinais', async () => {
      const tela = montar('# Olá\n- um **forte**');

      await tocar(tela, 10);
      expect(linhasNaTela(tela.container)).toEqual(['Olá', '- um **forte**']);

      act(() => tela.api().irPara(3));
      expect(linhasNaTela(tela.container)).toEqual(['# Olá', 'um forte']);
    });

    it('dada a linha tocada, quando saio do texto, então os sinais somem', async () => {
      const tela = montar('# Olá');
      await tocar(tela, 3);

      act(() => tela.conteudo().blur());

      await waitFor(() => expect(linhasNaTela(tela.container)).toEqual(['Olá']));
    });

    it('dados os sinais à vista, quando apago logo depois do negrito, então a formatação fica', async () => {
      const tela = montar('um **forte**');
      await tocar(tela, 12);

      fireEvent.keyDown(tela.conteudo(), { key: 'Backspace' });

      expect(tela.textoAtual()).toBe('um **fort**');
    });

    it('dado o cursor antes do sinal de uma tarefa, quando aperto Backspace, então a linha vira texto comum e não junta com a de cima', async () => {
      const tela = montar('acima\n- [ ] ligar');
      await tocar(tela, 6);

      fireEvent.keyDown(tela.conteudo(), { key: 'Backspace' });

      expect(tela.textoAtual()).toBe('acima\nligar');
    });
  });
});
