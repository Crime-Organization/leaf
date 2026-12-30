import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { useState } from 'react';
import { BarraDeFormatacao } from './BarraDeFormatacao';
import { EditorAoVivo, type ApiDoEditor } from './EditorAoVivo';
import { simularJanelas } from '../testes/janelas';

afterEach(cleanup);

beforeAll(simularJanelas);

/** A barra e o editor juntos, como ficam na tela, com um texto de partida. */
function Cenario({ inicial }: { inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [api, setApi] = useState<ApiDoEditor | null>(null);
  return (
    <>
      <BarraDeFormatacao editor={api} />
      <EditorAoVivo texto={texto} aoMudar={setTexto} aoPronto={setApi} />
    </>
  );
}

/** O editor que está na tela. */
function editorNaTela(): EditorView {
  const view = EditorView.findFromDOM(document.querySelector<HTMLElement>('.cm-editor')!);
  if (!view) throw new Error('O editor não foi desenhado.');
  return view;
}

/** Escreve letra a letra onde está o cursor, como o teclado faz. */
function digitar(texto: string) {
  for (const letra of texto) act(() => editorNaTela().dispatch(editorNaTela().state.replaceSelection(letra), { userEvent: 'input.type' }));
}

const textoDoEditor = () => editorNaTela().state.doc.toString();

/** O botão da barra com esse nome (o mesmo nome que o leitor de tela lê). */
const botao = (nome: string) => screen.getByRole('button', { name: nome });

describe('BarraDeFormatacao', () => {
  it('quando a barra aparece, então há um botão para cada item, com o nome do SEMPER', () => {
    render(<Cenario inicial={''} />);
    const barra = screen.getByRole('toolbar', { name: 'Formatação do texto' });
    const nomes = within(barra)
      .getAllByRole('button')
      .map(b => b.getAttribute('aria-label'));
    expect(nomes).toEqual([
      'Negrito (Ctrl+B)',
      'Itálico (Ctrl+I)',
      'Cabeçalho (Ctrl+Shift+2)',
      'Lista (Ctrl+Shift+8)',
      'Lista numerada (Ctrl+Shift+7)',
      'Lista de tarefas (Ctrl+Shift+9)',
      'Citação (Ctrl+Shift+.)',
      'Código (Ctrl+E)',
      'Link (Ctrl+K)',
      'Riscado (Ctrl+Shift+X)',
      'Marca-texto (Ctrl+Shift+H)',
      'Nota de rodapé (Ctrl+Shift+F)', 'Sublinhado (Ctrl+U)', 'Sobrescrito (Ctrl+Shift+6)', 'Subscrito (Ctrl+Shift+5)', 'Limpar formatação (Ctrl+\\)'
    ]);
  });

  it('dado um texto simples, quando aperto Cabeçalho, então a linha vira título de nível 2', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);
    expect(container.querySelector('.ao-vivo-linha-titulo-2')).toBeNull();

    fireEvent.click(botao('Cabeçalho (Ctrl+Shift+2)'));

    expect(container.querySelector('.ao-vivo-linha-titulo-2')).not.toBeNull();
  });

  it('dado um texto simples, quando aperto Lista, então a linha ganha a bolinha', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista (Ctrl+Shift+8)'));

    expect(container.querySelector('.ao-vivo-linha-lista')).not.toBeNull();
    expect(container.querySelector('.ao-vivo-marcador')).not.toBeNull();
  });

  it('dado um texto simples, quando aperto Lista de tarefas, então a linha ganha a caixinha desmarcada', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista de tarefas (Ctrl+Shift+9)'));

    const caixinha = container.querySelector<HTMLInputElement>('.ao-vivo-caixinha');
    expect(caixinha).not.toBeNull();
    expect(caixinha?.checked).toBe(false);
  });

  it('dado um texto simples, quando aperto Citação, então a linha vira citação', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Citação (Ctrl+Shift+.)'));

    expect(container.querySelector('.ao-vivo-linha-citacao')).not.toBeNull();
  });

  it('dado uma lista, quando aperto Lista numerada, então a linha vira item numerado', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista numerada (Ctrl+Shift+7)'));

    expect(container.querySelector('.ao-vivo-linha-numerada')).not.toBeNull();
  });

  it('dado um título, quando aperto Cabeçalho de novo, então ele volta a ser texto', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);
    fireEvent.click(botao('Cabeçalho (Ctrl+Shift+2)'));
    expect(container.querySelector('.ao-vivo-linha-titulo-2')).not.toBeNull();

    fireEvent.click(botao('Cabeçalho (Ctrl+Shift+2)'));

    expect(container.querySelector('.ao-vivo-linha-titulo-2')).toBeNull();
  });

  describe('sem nada escolhido', () => {
    it.each([
      ['Negrito (Ctrl+B)', '**'],
      ['Itálico (Ctrl+I)', '*'],
      ['Código (Ctrl+E)', '`']
    ])('quando aperto %s, então nenhum sinal entra no texto, e o que digito sai formatado', (nome, sinal) => {
      render(<Cenario inicial={''} />);

      fireEvent.click(botao(nome));
      expect(textoDoEditor()).toBe('');

      digitar('forte');
      expect(textoDoEditor()).toBe(`${sinal}forte${sinal}`);
    });

    it('dado o negrito ligado, quando aperto de novo antes de digitar, então o texto sai comum', () => {
      render(<Cenario inicial={''} />);
      fireEvent.click(botao('Negrito (Ctrl+B)'));
      fireEvent.click(botao('Negrito (Ctrl+B)'));

      digitar('comum');

      expect(textoDoEditor()).toBe('comum');
    });

    it('dado um trecho em negrito, quando digito um espaço no fim dele, então os sinais continuam valendo', () => {
      render(<Cenario inicial={''} />);
      fireEvent.click(botao('Negrito (Ctrl+B)'));

      digitar('forte e');

      expect(textoDoEditor()).toMatch(/^\*\*forte( e\*\*|\*\* e)$/);
    });
  });

  it('dados os sinais à vista por dois cliques, quando digito neles, então o texto entra no próprio sinal', () => {
    render(<Cenario inicial={'# Olá'} />);
    act(() => editorNaTela().dispatch({ selection: { anchor: 2, head: 5 } }));
    fireEvent.doubleClick(editorNaTela().contentDOM);
    act(() => editorNaTela().dispatch({ selection: { anchor: 0 } }));

    digitar('#');

    expect(textoDoEditor()).toBe('## Olá');
  });

  describe('o Link', () => {
    /** Escolhe o texto inteiro, abre a janela do link e escreve o endereço. */
    function pedirLink(endereco: string) {
      act(() => editorNaTela().dispatch({ selection: { anchor: 0, head: editorNaTela().state.doc.length } }));
      fireEvent.click(botao('Link (Ctrl+K)'));
      fireEvent.change(screen.getByRole('textbox', { name: 'Endereço do link' }), { target: { value: endereco } });
    }

    it('dado um trecho escolhido, quando confirmo o endereço, então ele vira link e a janela fecha', () => {
      render(<Cenario inicial={'site'} />);
      pedirLink('https://exemplo.com/a');

      fireEvent.click(botao('Pôr link'));

      expect(textoDoEditor()).toBe('[site](https://exemplo.com/a)');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('dado um endereço perigoso, quando confirmo, então nada muda e a janela diz por quê', () => {
      render(<Cenario inicial={'site'} />);
      pedirLink('javascript:alert(1)');

      fireEvent.click(botao('Pôr link'));

      expect(textoDoEditor()).toBe('site');
      expect(screen.getByRole('alert').textContent).toContain('Esse endereço não vira link');
    });

    it('dada a janela aberta, quando cancelo, então nada muda', () => {
      render(<Cenario inicial={'site'} />);
      pedirLink('https://exemplo.com/a');

      fireEvent.click(botao('Cancelar'));

      expect(textoDoEditor()).toBe('site');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('dado um endereço completo colado depois do "https://" do campo, então o link não fica com o começo dobrado', () => {
    render(<Cenario inicial={'um texto'} />);
    act(() => editorNaTela().dispatch({ selection: { anchor: 3, head: 8 } }));
    fireEvent.click(botao('Link (Ctrl+K)'));
    fireEvent.change(screen.getByLabelText('Endereço do link'), { target: { value: 'https://https://exemplo.com/a' } });
    fireEvent.click(botao('Pôr link'));
    expect(textoDoEditor()).toBe('um [texto](https://exemplo.com/a)');
  });
});
