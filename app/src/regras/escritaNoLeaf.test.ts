import { describe, expect, it } from 'vitest';
import {
  alternarInicioNoLeaf, alternarMarcaNoLeaf, apagarNoLeaf, enterNoLeaf, escreverComMarcaNoLeaf, escreverNoEscolhidoNoLeaf, marcarNoCursorNoLeaf,
  ondeEscreverNoLeaf, porNotaDeRodape, type MarcaDoLeaf
} from './escritaNoLeaf';
import type { Escolha } from './formatacao';
import { lerTexto } from './leituraDoLeaf';

/** O texto com a escolha entre "[[" e "]]", ou o cursor em "¦". */
function ler(marcado: string): Escolha {
  const cursor = marcado.indexOf('¦');
  if (cursor >= 0) return { texto: marcado.replace('¦', ''), inicio: cursor, fim: cursor };
  const inicio = marcado.indexOf('[[');
  const texto = marcado.replace('[[', '');
  return { texto: texto.replace(']]', ''), inicio, fim: texto.indexOf(']]') };
}
function mostrar(e: Escolha | null) {
  if (!e) return null;
  if (e.inicio === e.fim) return e.texto.slice(0, e.inicio) + '¦' + e.texto.slice(e.inicio);
  return e.texto.slice(0, e.inicio) + '[[' + e.texto.slice(e.inicio, e.fim) + ']]' + e.texto.slice(e.fim);
}
const comLinhas = (e: Escolha) => lerTexto(e.texto);

describe('Backspace e Delete', () => {
  const apagar = (marcado: string, paraTras: boolean) => {
    const e = ler(marcado);
    return mostrar(apagarNoLeaf(comLinhas(e), e, paraTras));
  };

  it.each([
    ['==ab==¦', '==a¦=='],
    ['x ==a==¦', 'x ¦'],
    ['#### **ab**¦', '#### **a¦**'],
    ['#### ¦a', '¦a'],
    ['> [!NOTE] ¦Prazo', '> ¦Prazo'],
    ['> [!NOTE] a¦', '> [!NOTE] ¦'],
    ['[^1]: ¦a', '¦a'],
    ['réu[^1]¦', 'réu¦'],
    ['**réu[^1]**¦', '**réu¦**']
  ])('dado "%s", quando aperto Backspace, então fica "%s"', (antes, depois) => {
    expect(apagar(antes, true)).toBe(depois);
  });

  it.each([
    ['¦==ab==', '¦==b=='],
    ['réu¦[^1] a', 'réu¦ a'],
    ['a¦\n#### b', 'a¦b'],
    ['a¦\n> [!TIP] b', 'a¦b']
  ])('dado "%s", quando aperto Delete, então fica "%s"', (antes, depois) => {
    expect(apagar(antes, false)).toBe(depois);
  });

  it('dado o título de uma caixa todo escolhido, desde o começo da linha, quando apago, então a caixa fica', () => {
    expect(apagar('[[> [!NOTE] Prazo]]', true)).toBe('> [!NOTE] ¦');
  });
});

describe('escrever', () => {
  const digitar = (marcado: string, letra: string) => {
    const e = ler(marcado);
    const onde = ondeEscreverNoLeaf(comLinhas(e), e.texto, e.inicio, letra);
    return e.texto.slice(0, onde) + letra + e.texto.slice(onde);
  };

  it.each([
    ['==contrato==¦', 's', '==contratos=='],
    ['#### **a**¦', 'b', '#### **ab**'],
    ['==a=¦', '=', '==a=='],
    ['¦#### a', 'b', '#### ba']
  ])('dado "%s", quando digito "%s", então fica "%s"', (antes, letra, depois) => {
    expect(digitar(antes, letra)).toBe(depois);
  });

  it('dado um trecho escolhido numa parte marcada, quando escrevo por cima, então a marca continua', () => {
    const e = ler('==a[[b]]c==');
    expect(mostrar(escreverNoEscolhidoNoLeaf(comLinhas(e), e, 'x'))).toBe('==ax¦c==');
  });

  it.each([
    ['> [!NOTE]¦', '> [!NOTE]\n> ¦'],
    ['> [!NOTE] Prazo¦', '> [!NOTE] Prazo\n> ¦'],
    ['> [!NOTE]\n> ¦', '> [!NOTE]\n¦'],
    ['#### ¦a', '\n#### ¦a']
  ])('dado "%s", quando aperto Enter, então fica "%s"', (antes, depois) => {
    const e = ler(antes);
    const linha = comLinhas(e).find(l => e.inicio >= l.inicio && e.inicio <= l.fim)!;
    expect(mostrar(enterNoLeaf(linha, e))).toBe(depois);
  });
});

describe('as marcas', () => {
  it.each<[MarcaDoLeaf, string, string]>([
    ['realce', 'um [[trecho]] aqui', 'um ==[[trecho]]== aqui'],
    ['tachado', '**um** [[trecho_x]]', '**um** ~~[[trecho_x]]~~'],
    ['realce', '[[a\n#### b\n> [!NOTE] c]]', '[[==a==\n#### ==b==\n> [!NOTE] ==c==]]'],
    ['negrito', '[[#### a]]', '#### **[[a]]**'],
    ['negrito', 'pala[[vra]]', 'pala**[[vra]]**'],
    ['realce', 'pa[[la]]vra', 'pa==[[la]]==vra']
  ])('dado o botão %s, quando marco "%s", então fica "%s", e apertar de novo desfaz', (marca, antes, depois) => {
    const e = ler(antes);
    const marcado = alternarMarcaNoLeaf(e, marca);
    expect(mostrar(marcado)).toBe(depois);
    expect(alternarMarcaNoLeaf(marcado, marca).texto).toBe(e.texto);
  });

  it.each<[MarcaDoLeaf, string, string]>([
    ['negrito', '[[pala**vra**]]', '**palavra**'],
    ['realce', '[[pala==vra==]]', '==palavra==']
  ])('dada uma palavra com metade em %s, quando marco a palavra toda, então ela fica toda, sem sinal sobrando', (marca, antes, depois) => {
    expect(alternarMarcaNoLeaf(ler(antes), marca).texto).toBe(depois);
  });

  it('dado o cursor parado, quando ligo o marca-texto e digito, então o que entra fica marcado', () => {
    const r = marcarNoCursorNoLeaf('a * ', 4, 'realce');
    expect(r).toEqual({ pendente: { posicao: 4, marca: 'realce', ligar: true } });
    if (!('pendente' in r)) return;
    expect(mostrar(escreverComMarcaNoLeaf('a * ', r.pendente, 'x').escolha)).toBe('a * ==x¦==');
  });

  it('dado o cursor no meio de uma palavra, quando aperto o riscado, então a palavra toda fica riscada', () => {
    const r = marcarNoCursorNoLeaf('um prazo', 5, 'tachado');
    expect('troca' in r && r.troca.texto).toBe('um ~~prazo~~');
  });
});

describe('os botões de começo de linha', () => {
  it.each([
    ['#### a¦', 'titulo' as const, '## a¦'],
    ['> [!NOTE] a¦', 'lista' as const, '- a¦'],
    ['> [!NOTE] a¦', 'citacao' as const, 'a¦'],
    ['[^1]: a¦', 'lista' as const, '- a¦']
  ])('dado "%s", quando aperto %s, então fica "%s"', (antes, tipo, depois) => {
    expect(mostrar(alternarInicioNoLeaf(ler(antes), tipo))).toBe(depois);
  });
});

describe('a nota de rodapé nova', () => {
  it.each([
    ['réu¦ citado', 'réu[^1] citado\n\n[^1]: ¦'],
    ['a[^3] b¦\n\n[^3]: x\n', 'a[^3] b[^4]\n\n[^3]: x\n[^4]: ¦'],
    ['[a¦b](https://a.b) c', '[ab](https://a.b)[^1] c\n\n[^1]: ¦'],
    ['`a¦b`', '`ab`[^1]\n\n[^1]: ¦']
  ])('dado "%s", então fica "%s"', (antes, depois) => {
    expect(mostrar(porNotaDeRodape(ler(antes)))).toBe(depois);
  });

  it('dado o cursor num bloco de código ou numa nota, então nada muda', () => {
    for (const texto of ['```\na¦\n```', '[^1]: a¦']) expect(mostrar(porNotaDeRodape(ler(texto)))).toBe(texto);
  });
});
