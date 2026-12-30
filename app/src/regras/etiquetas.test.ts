import { describe, expect, it } from 'vitest';
import { alternarMarcaNoLeaf, apagarNoLeaf, escreverNoEscolhidoNoLeaf, limparFormatacao, marcarNoCursorNoLeaf } from './escritaNoLeaf';
import type { Escolha } from './formatacao';
import { lerTexto, pedacosNoLeaf } from './leituraDoLeaf';

/** O texto com "[" e "]" em volta do escolhido, ou "|" no cursor. */
function de(marcado: string): Escolha {
  if (marcado.includes('|')) return { texto: marcado.replace('|', ''), inicio: marcado.indexOf('|'), fim: marcado.indexOf('|') };
  return { texto: marcado.replace(/[[\]]/g, ''), inicio: marcado.indexOf('['), fim: marcado.indexOf(']') - 1 };
}
const para = ({ texto, inicio, fim }: Escolha) =>
  inicio === fim ? `${texto.slice(0, inicio)}|${texto.slice(inicio)}` : `${texto.slice(0, inicio)}[${texto.slice(inicio, fim)}]${texto.slice(fim)}`;
const apagar = (marcado: string, paraTras = true) => {
  const e = de(marcado);
  const r = apagarNoLeaf(lerTexto(e.texto), e, paraTras);
  return r && para(r);
};

describe('ler', () => {
  it('dadas as três etiquetas, então cada uma marca o trecho dela, também junto com o negrito', () => {
    expect(pedacosNoLeaf('H<sub>2</sub>O e <u>a **b**</u> x<sup>2</sup>')).toEqual([
      { texto: 'H', marcas: [] }, { texto: '2', marcas: ['subscrito'] }, { texto: 'O e ', marcas: [] },
      { texto: 'a ', marcas: ['sublinhado'] }, { texto: 'b', marcas: ['negrito', 'sublinhado'] },
      { texto: ' x', marcas: [] }, { texto: '2', marcas: ['sobrescrito'] }
    ]);
  });

  it('dada uma etiqueta sem par ou dentro de um código, então fica como texto', () => {
    expect(lerTexto('a <u>b')[0].etiquetas).toEqual([]);
    expect(lerTexto('`<u>b</u>`')[0].etiquetas).toEqual([]);
  });
});

describe('o botão', () => {
  it.each([
    ['um [prazo] só', 'um <u>[prazo]</u> só'],
    ['um <u>[prazo]</u> só', 'um [prazo] só'],
    ['[<u>prazo</u>]', '[prazo]'],
    ['<u>um [prazo] só</u>', '<u>um </u>[prazo]<u> só</u>'],
    ['a<u>b[c</u>d]', 'a<u>[bcd]</u>'],
    ['[- um\n- dois]', '- <u>[um</u>\n- <u>dois]</u>']
  ])('dado %s, quando aperto Sublinhado, então fica %s', (antes, depois) => {
    expect(para(alternarMarcaNoLeaf(de(antes), 'sublinhado'))).toBe(depois);
  });

  it.each([
    ['a |', 'a <u>|</u>'],
    ['pa|lavra', '<u>pa|lavra</u>'],
    ['<u>pa|lavra</u>', 'pa|lavra'],
    ['<u>palavra|</u>', '<u>palavra</u>|']
  ])('dado o cursor em %s, então fica %s', (antes, depois) => {
    const e = de(antes);
    const r = marcarNoCursorNoLeaf(e.texto, e.inicio, 'sublinhado');
    expect('troca' in r && para(r.troca)).toBe(depois);
  });
});

describe('apagar', () => {
  it.each([
    ['<u>ab</u>|', '<u>a|</u>'],
    ['<u>a</u>|', '|'],
    ['**<u>a</u>**|', '|'],
    ['x\n<u>|ab</u>', 'x|<u>ab</u>'],
    ['a[b<u>c]d</u>', 'a|<u>d</u>'],
    ['<u>a[b</u>c]d', '<u>a|</u>d'],
    ['a[b<u>c</u>]d', 'a|d']
  ])('dado %s, quando aperto Backspace, então fica %s, sem etiqueta à mostra', (antes, depois) => {
    expect(apagar(antes)).toBe(depois);
  });

  it('dado o cursor antes do sublinhado, quando aperto Delete, então sai a letra', () => {
    expect(apagar('|<u>ab</u>', false)).toBe('<u>|b</u>');
  });

  it('dado um trecho sublinhado escolhido, quando escrevo por cima, então não sobra etiqueta', () => {
    const e = de('a <u>[bc]</u>');
    expect(escreverNoEscolhidoNoLeaf(lerTexto(e.texto), e, 'x')?.texto).toBe('a x');
  });
});

describe('limpar formatação', () => {
  it.each([
    ['[**a** *b* ~~c~~ ==d== `e` <u>f</u>]', '[a b c d e f]'],
    ['ab**c[d]e**', 'ab**c**[d]**e**'],
    ['## [**a**\n- <u>b</u>]', '## [a\n- b]'],
  ])('dado %s, então fica %s', (antes, depois) => {
    expect(para(limparFormatacao(de(antes)))).toBe(depois);
  });

  it('dado o cursor, então vale para a linha dele, e o cursor não sai do lugar', () => {
    expect(para(limparFormatacao(de('**a**\n**b|c** *d*')))).toBe('**a**\nb|c d');
  });

  it('dado um link, então ele fica', () => {
    const texto = '**[a](https://a.b/)**';
    expect(limparFormatacao({ texto, inicio: 0, fim: texto.length }).texto).toBe('[a](https://a.b/)');
  });
});
