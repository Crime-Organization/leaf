import { cleanup, fireEvent } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { editorNaTela, montarNaTela, textoDoEditor } from '../testes/editorNaTela';
import { deHtml } from './colarFormatado';

afterEach(cleanup);

/** A área de transferência de mentira: o jsdom não tem uma. */
function transferencia(dados: Record<string, string>) {
  return { getData: (tipo: string) => dados[tipo] ?? '', setData: (tipo: string, valor: string) => { dados[tipo] = valor; }, get types() { return Object.keys(dados); } };
}
const colar = (dados: Record<string, string>) => act(() => { fireEvent.paste(editorNaTela().contentDOM, { clipboardData: transferencia(dados) }); });
const escolher = (anchor: number, head = anchor) => act(() => editorNaTela().dispatch({ selection: { anchor, head } }));

describe('o HTML em Markdown', () => {
  it.each([
    ['negrito e itálico', '<p>um <b>dois</b> <i>três</i></p>', 'um **dois** *três*'],
    ['as marcas do Leaf', '<p><s>a</s> <mark>b</mark> <u>c</u> x<sup>2</sup></p>', '~~a~~ ==b== <u>c</u> x<sup>2</sup>'],
    ['parágrafos e quebras', '<h2>T</h2><p>a<br>b</p><p><b>c</b></p>', '## T\n\na\nb\n\n**c**'],
    ['listas', '<ul><li>a</li><li><p>b</p></li></ul><ol start="3"><li>c</li><li>d</li></ol>', '- a\n- b\n\n3. c\n4. d'],
    ['uma lista dentro da outra', '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>', '- a\n- b\n- c'],
    ['tarefas', '<ul><li><input type="checkbox" checked> a</li><li><input type="checkbox"> b</li></ul>', '- [x] a\n- [ ] b'],
    ['links', '<a href="https://leaf.test/">Leaf</a> e <a href="javascript:x()">não</a>', '[Leaf](https://leaf.test/) e não'],
    ['uma tabela', '<table><tr><td>a</td><td><b>b|c</b></td></tr><tr><td>1</td></tr></table>', '| a | **b\\|c** |\n| --- | --- |\n| 1 |  |'],
    ['a página de um e-mail', '<table><tr><td><p>a</p><p><b>b</b></p></td></tr></table>', 'a\n\n**b**'],
    ['código', '<pre><code>x = 1\ny</code></pre>', '```\nx = 1\ny\n```'],
    ['o Google Docs', '<b style="font-weight:normal"><p><span style="font-weight:700">a</span><span style="font-weight:400"> b </span><span style="font-style:italic">c</span></p></b>', '**a** b *c*'],
    ['a lista do Word', '<p class="MsoListParagraphCxSpFirst"><span style="mso-list:Ignore">·<span>&nbsp;&nbsp;</span></span>a</p><p class="MsoListParagraphCxSpLast"><span style="mso-list:Ignore">·</span>b</p>', '- a\n- b'],
    ['a lista numerada do Word', '<p class="MsoListParagraph"><span style="mso-list:Ignore">1.</span>a</p><p class="MsoListParagraph"><span style="mso-list:Ignore">2.</span>b</p>', '1. a\n2. b']
  ])('dado o HTML com %s, então vira o Markdown dele', (_nome, html, markdown) => {
    expect(deHtml(html)).toBe(markdown);
  });

  it('dado um HTML sem formatação, então vale o texto comum', () => {
    expect(deHtml('<div>a</div><div>b</div>')).toBeNull();
  });
});

describe('copiar e colar no editor', () => {
  it('dado um trecho formatado, quando colo, então ele entra com a formatação', () => {
    montarNaTela('');
    colar({ 'text/plain': 'oi', 'text/html': '<b>oi</b>' });
    expect(textoDoEditor()).toBe('**oi**');
  });

  it('dada uma lista, quando a colo no fim de uma linha, então ela fica separada', () => {
    montarNaTela('antes');
    escolher(5);
    colar({ 'text/plain': 'a', 'text/html': '<ul><li>a</li></ul>' });
    expect(textoDoEditor()).toBe('antes\n\n- a');
  });

  it('dado o cursor num bloco de código, ou um texto de um editor de código, quando colo, então entra o texto comum', () => {
    montarNaTela('```\n\n```');
    escolher(4);
    colar({ 'text/plain': 'x', 'text/html': '<b>x</b>' });
    expect(textoDoEditor()).toBe('```\nx\n```');
    cleanup();
    montarNaTela('');
    colar({ 'text/plain': 'x', 'text/html': '<b>x</b>', 'vscode-editor-data': '{}' });
    expect(textoDoEditor()).toBe('x');
  });

  it('dado um trecho escolhido, quando o copio, então leva o Markdown e o HTML; colado de volta, é o mesmo Markdown', () => {
    montarNaTela('um **dois**');
    escolher(0, 11);
    const dados: Record<string, string> = {};
    act(() => { fireEvent.copy(editorNaTela().contentDOM, { clipboardData: transferencia(dados) }); });
    expect(dados['text/plain']).toBe('um **dois**');
    expect(dados['text/html']).toContain('<p>um <strong>dois</strong></p>');
    escolher(11);
    colar(dados);
    expect(textoDoEditor()).toBe('um **dois**um **dois**');
  });
});
