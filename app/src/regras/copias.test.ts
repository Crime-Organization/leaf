import { describe, expect, it } from 'vitest';
import { documentoNovo } from './arquivoMarkdown';
import { aQueVale, lerCopia, porDocumento, recuperaveis, venceu, type Copia } from './copias';

const copia = (mais: Partial<Copia> & { texto?: string } = {}): Copia => {
  const { texto = 'x', ...resto } = mais;
  return {
    id: 'a', revisao: 'r1', base: null, quando: '2026-12-25T10:00:00.000Z', descartada: false,
    aba: { documento: documentoNovo('', texto), nome: null, doLeaf: false, salvo: '', noDisco: '', caminho: null }, ...resto
  };
};

describe('qual cópia vale', () => {
  const antes = copia({ revisao: 'r1', texto: 'antes' });

  it('dada uma que veio da outra, então vale a que veio depois, na ordem que for', () => {
    const depois = copia({ revisao: 'r2', base: 'r1', texto: 'depois' });
    expect(aQueVale(antes, depois)).toBe(depois);
    expect(aQueVale(depois, antes)).toBe(depois);
  });

  it('dadas duas que saíram da mesma, com textos diferentes, então só a pessoa diz', () => {
    expect(aQueVale(copia({ revisao: 'r2', base: 'r1', texto: 'daqui' }), copia({ revisao: 'r3', base: 'r1', texto: 'de lá' }))).toBeNull();
  });

  it('dado o mesmo texto nas duas, então vale a mais nova, sem perguntar', () => {
    const nova = copia({ revisao: 'r3', quando: '2026-12-25T11:00:00.000Z' });
    expect(aQueVale(copia({ revisao: 'r2' }), nova)).toBe(nova);
  });

  it('dada uma aberta e outra descartada, então vale a aberta', () => {
    const aberta = copia({ revisao: 'r2', texto: 'aberta' });
    expect(aQueVale(copia({ revisao: 'r3', descartada: true }), aberta)).toBe(aberta);
  });
});

it('dada a cópia a mais que o Google Drive deixa, então ela fica junto do mesmo documento', () => {
  const lidas = [{ arquivo: 'a.age', copia: copia() }, { arquivo: 'b.age', copia: copia({ id: 'b' }) }, { arquivo: 'a (1).age', copia: copia() }];
  expect(porDocumento(lidas).map(g => g.map(l => l.arquivo))).toEqual([['a.age', 'a (1).age'], ['b.age']]);
});

it('dada uma cópia descartada, então ela vence depois de 30 dias; a aberta, nunca', () => {
  const dia = (n: number) => Date.parse('2026-12-25T10:00:00.000Z') + n * 24 * 60 * 60 * 1000;
  expect(venceu(copia({ descartada: true }), dia(30))).toBe(false);
  expect(venceu(copia({ descartada: true }), dia(31))).toBe(true);
  expect(venceu(copia(), dia(400))).toBe(false);
});

it('dadas várias, então só as descartadas se recuperam, da mais nova para a mais antiga', () => {
  const velha = copia({ id: 'v', descartada: true, quando: '2026-12-01T00:00:00.000Z' });
  const nova = copia({ id: 'n', descartada: true, quando: '2026-12-02T00:00:00.000Z' });
  expect(recuperaveis([velha, copia(), nova])).toEqual([nova, velha]);
});

it('dado um arquivo que não é uma cópia, então ele é deixado de lado', () => {
  expect(lerCopia(JSON.stringify(copia()))).toEqual(copia());
  for (const outro of ['', 'texto', '{}', 'null', '{"id":"a","revisao":"b"}']) expect(lerCopia(outro)).toBeNull();
});
