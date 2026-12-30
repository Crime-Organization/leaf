import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { runScopeHandlers } from '@codemirror/view';
import { apiDoEditor, digitar, montarNaTela, textoDoEditor } from '../testes/editorNaTela';

afterEach(cleanup);

const TABELA = '| a | b |\n| --- | --- |\n| 1 | **2** |';
const TEXTO = `antes\n\n${TABELA}\n\ndepois`;
const INICIO = TEXTO.indexOf('|');
const FIM = INICIO + TABELA.length;

const celula = (nome: string) => screen.getByRole('textbox', { name: nome });
const focar = (nome: string) => act(() => celula(nome).focus());
const tecla = (key: string, mais = {}) => fireEvent.keyDown(document.activeElement!, { key, ...mais });
const botao = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));
function escrever(texto: string) {
  document.activeElement!.textContent = texto;
  fireEvent.input(document.activeElement!);
}
/** Aperta uma tecla no texto, fora da tabela. */
const teclaNoTexto = (view: ReturnType<typeof montarNaTela>, key: string) =>
  act(() => { runScopeHandlers(view, new KeyboardEvent('keydown', { key }), 'editor'); });
const irPara = (view: ReturnType<typeof montarNaTela>, posicao: number) => act(() => view.dispatch({ selection: { anchor: posicao } }));

describe('a tabela no texto', () => {
  it('dada uma tabela, quando aparece, então é uma tabela de verdade, com a formatação e sem os sinais', () => {
    montarNaTela(TEXTO);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(celula('Linha 1, coluna 2').textContent).toBe('2');
  });

  it('dada uma célula formatada, quando entro nela, então vejo os sinais; quando saio, eles somem', async () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 2');
    expect(celula('Linha 1, coluna 2').textContent).toBe('**2**');
    focar('Linha 1, coluna 1');
    await act(async () => {});
    expect(celula('Linha 1, coluna 2').textContent).toBe('2');
  });

  it('quando escrevo numa célula, então só ela muda no texto, e o Ctrl+Z desfaz', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 1');
    escrever('x | y');
    expect(textoDoEditor()).toBe(TEXTO.replace('| 1 |', '| x \\| y |'));
    tecla('z', { ctrlKey: true });
    expect(textoDoEditor()).toBe(TEXTO);
  });

  it('dada a última célula, quando aperto Tab, então nasce uma linha e o cursor vai para ela', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 2');
    tecla('Tab');
    expect(textoDoEditor()).toContain('| 1 | **2** |\n|  |  |\n');
    expect(document.activeElement).toBe(celula('Linha 2, coluna 1'));
  });

  it('quando uso os botões, então as linhas e as colunas entram e saem', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 1');
    botao('+ Coluna');
    expect(textoDoEditor()).toContain('| a |  | b |');
    botao('Tirar coluna');
    expect(textoDoEditor()).toBe(TEXTO);
    botao('+ Linha');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    botao('Tirar tabela');
    expect(textoDoEditor()).toBe('antes\n\n\n\ndepois');
  });

  it('quando alinho a coluna, então o texto guarda o alinhamento, o botão fica marcado e repetir o tira', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 2');
    botao('Alinhar no centro');
    expect(textoDoEditor()).toContain('| --- | :---: |');
    expect(screen.getByRole('button', { name: 'Alinhar no centro' }).getAttribute('aria-pressed')).toBe('true');
    botao('Alinhar no centro');
    expect(textoDoEditor()).toBe(TEXTO);
  });

  it('quando aperto Alt e as setas, então a linha e a coluna mudam de lugar com o cursor', () => {
    montarNaTela('| a | b |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |');
    focar('Linha 1, coluna 1');
    tecla('ArrowDown', { altKey: true });
    tecla('ArrowRight', { altKey: true });
    expect(textoDoEditor()).toBe('| b | a |\n| --- | --- |\n| 4 | 3 |\n| 2 | 1 |');
    expect(document.activeElement).toBe(celula('Linha 2, coluna 2'));
    tecla('ArrowDown', { altKey: true });
    expect(textoDoEditor()).toContain('| 2 | 1 |');
  });

  it('dado um trecho escolhido na célula, quando ponho negrito, então os sinais entram na célula', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 1');
    tecla('a', { ctrlKey: true });
    act(() => apiDoEditor().marcar('negrito'));
    expect(textoDoEditor()).toContain('| **1** |');
  });

  it('dado o cursor numa célula, quando aperto Cabeçalho na barra, então nada muda', () => {
    montarNaTela(TEXTO);
    focar('Linha 1, coluna 1');
    botao('Cabeçalho (Ctrl+Shift+2)');
    expect(textoDoEditor()).toBe(TEXTO);
  });
});

describe('em volta da tabela', () => {
  it('dado o cursor colado na tabela, quando digito, então o texto vai para um parágrafo próprio', () => {
    const view = montarNaTela(TEXTO);
    irPara(view, FIM);
    digitar('ab');
    expect(textoDoEditor()).toBe(TEXTO.replace(TABELA, `${TABELA}\n\nab`));
    irPara(view, INICIO);
    digitar('c');
    expect(textoDoEditor()).toContain(`antes\n\nc\n\n${TABELA}`);
  });

  it('dado o cursor colado na tabela, quando uso a barra, então o Markdown dela não se desmancha', () => {
    const view = montarNaTela(TEXTO);
    irPara(view, INICIO);
    botao('Negrito (Ctrl+B)');
    botao('Lista (Ctrl+Shift+8)');
    expect(textoDoEditor()).toBe(TEXTO);
  });

  it('dada a linha depois da tabela, quando apago para trás, então entro na última linha dela e o texto fica igual', () => {
    const view = montarNaTela(TEXTO);
    irPara(view, FIM + 1);
    teclaNoTexto(view, 'Backspace');
    expect(textoDoEditor()).toBe(TEXTO);
    expect(document.activeElement).toBe(celula('Linha 1, coluna 1'));
  });

  it('dada uma tabela escrita à mão, então ela só é desenhada quando o cursor sai dela', () => {
    const view = montarNaTela('');
    digitar('| a |\n|---|\n| 1 |');
    expect(screen.queryByRole('table')).toBeNull();
    irPara(view, 0);
    expect(screen.queryByRole('table')).toBeNull();
    irPara(view, view.state.doc.length);
    digitar('\n');
    expect(screen.queryByRole('table')).not.toBeNull();
  });
});
