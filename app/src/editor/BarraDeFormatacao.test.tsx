import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { BarraDeFormatacao } from './BarraDeFormatacao';
import { EditorAoVivo, type ApiDoEditor, type ModoDaMarcacao } from './EditorAoVivo';

afterEach(cleanup);

/** A barra e o editor juntos, como ficam na tela, com um texto de partida. */
function Cenario({ inicial }: { inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [api, setApi] = useState<ApiDoEditor | null>(null);
  const [modo, setModo] = useState<ModoDaMarcacao>('escondida');
  return (
    <>
      <BarraDeFormatacao
        editor={api}
        modoDaMarcacao={modo}
        aoTrocarModoDaMarcacao={() => setModo(atual => (atual === 'suave' ? 'escondida' : 'suave'))}
      />
      <EditorAoVivo texto={texto} aoMudar={setTexto} aoPronto={setApi} modoDaMarcacao={modo} />
    </>
  );
}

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
      'Cabeçalho',
      'Lista',
      'Lista numerada',
      'Lista de tarefas',
      'Citação',
      'Código',
      'Link'
    ]);
  });

  it('quando a barra aparece, então o botão da marcação começa desligado: o modo do SEMPER', () => {
    render(<Cenario inicial={''} />);
    expect(botao('Mostrar marcação').getAttribute('aria-pressed')).toBe('false');
  });

  it('dado o modo escondido, quando aperto Mostrar marcação, então os sinais aparecem apagados', () => {
    const { container } = render(<Cenario inicial={'# Título'} />);
    expect(container.querySelector('.cm-content')?.textContent).toBe('Título');

    fireEvent.click(botao('Mostrar marcação'));

    expect(container.querySelector('.cm-content')?.textContent).toContain('#');
    expect(container.querySelector('.ao-vivo-suave')).not.toBeNull();
    expect(botao('Marcação à vista').getAttribute('aria-pressed')).toBe('true');
  });

  it('dado o modo à vista, quando aperto o botão de novo, então os sinais somem outra vez', () => {
    const { container } = render(<Cenario inicial={'# Título'} />);
    fireEvent.click(botao('Mostrar marcação'));
    expect(container.querySelector('.ao-vivo-suave')).not.toBeNull();

    fireEvent.click(botao('Marcação à vista'));

    expect(container.querySelector('.ao-vivo-suave')).toBeNull();
    expect(container.querySelector('.cm-content')?.textContent).toBe('Título');
  });

  it('dado um texto simples, quando aperto Cabeçalho, então a linha vira título de nível 2', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);
    expect(container.querySelector('.ao-vivo-linha-titulo-2')).toBeNull();

    fireEvent.click(botao('Cabeçalho'));

    expect(container.querySelector('.ao-vivo-linha-titulo-2')).not.toBeNull();
  });

  it('dado um texto simples, quando aperto Lista, então a linha ganha a bolinha', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista'));

    expect(container.querySelector('.ao-vivo-linha-lista')).not.toBeNull();
    expect(container.querySelector('.ao-vivo-marcador')).not.toBeNull();
  });

  it('dado um texto simples, quando aperto Lista de tarefas, então a linha ganha a caixinha desmarcada', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista de tarefas'));

    const caixinha = container.querySelector<HTMLInputElement>('.ao-vivo-caixinha');
    expect(caixinha).not.toBeNull();
    expect(caixinha?.checked).toBe(false);
  });

  it('dado um texto simples, quando aperto Citação, então a linha vira citação', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Citação'));

    expect(container.querySelector('.ao-vivo-linha-citacao')).not.toBeNull();
  });

  it('dado uma lista, quando aperto Lista numerada, então a linha vira item numerado', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);

    fireEvent.click(botao('Lista numerada'));

    expect(container.querySelector('.ao-vivo-linha-numerada')).not.toBeNull();
  });

  it('dado um título, quando aperto Cabeçalho de novo, então ele volta a ser texto', () => {
    const { container } = render(<Cenario inicial={'uma linha'} />);
    fireEvent.click(botao('Cabeçalho'));
    expect(container.querySelector('.ao-vivo-linha-titulo-2')).not.toBeNull();

    fireEvent.click(botao('Cabeçalho'));

    expect(container.querySelector('.ao-vivo-linha-titulo-2')).toBeNull();
  });
});
