import { describe, expect, it } from 'vitest';
import type { Anotacao } from './anotacao';
import { comODeLa, comOsPendentes, oQueFalta, type Ficha } from './guardada';

const la = (id: string, mais: Partial<Anotacao> = {}): Anotacao => ({ id, codigo: id.toUpperCase(), titulo: id, texto: 'de lá', pasta_id: null, atualizado_em: '1', ...mais });
const MINHA = { titulo: 'minha', texto: 'meu' };

describe('a anotação guardada neste computador', () => {
  it('dado o que há aqui e lá, então baixa o que falta e o que mudou, e tira o que sumiu', () => {
    const daqui: Ficha[] = [la('igual'), la('velha'), la('sumiu')];
    expect(oQueFalta([la('igual'), la('velha', { atualizado_em: '2' }), la('falta')], daqui)).toEqual({ baixar: ['velha', 'falta'], tirar: ['sumiu'] });
  });

  it('dado algo que ainda não subiu, então nem baixa por cima nem tira', () => {
    const daqui: Ficha[] = [{ ...la('velha'), escrito: MINHA }, { ...la('sumiu'), pastaNova: { id: null } }, { ...la('n'), nova: true, escrito: MINHA }];
    expect(oQueFalta([la('velha', { atualizado_em: '2' })], daqui)).toEqual({ baixar: [], tirar: [] });
  });

  it('dado o que chega de lá, então o que escrevi depois continua à espera, e o que já subiu não', () => {
    const antes: Ficha = { ...la('a'), escrito: MINHA, pastaNova: { id: 'p1' } };
    expect(comODeLa(antes, la('a', { atualizado_em: '2' }))).toMatchObject({ atualizado_em: '2', escrito: MINHA, pastaNova: { id: 'p1' } });
    const subiu = comODeLa(antes, la('a', { ...MINHA, pasta_id: 'p1' }));
    expect(subiu).toEqual(la('a', { ...MINHA, pasta_id: 'p1' }));
    expect(comODeLa(null, la('a'))).toEqual(la('a'));
  });

  it('dada a lista, então mostra o título e a pasta que a pessoa deu, e as anotações novas', () => {
    const daqui: Ficha[] = [{ ...la('a'), escrito: MINHA }, { ...la('b', { pasta_id: 'p1' }), pastaNova: { id: null } }, { ...la('n', { pasta_id: 'p2' }), nova: true, escrito: MINHA }];
    const lista = comOsPendentes([la('a'), la('b', { pasta_id: 'p1' }), la('c')], daqui);
    expect(lista.map(({ titulo, pasta_id }) => [titulo, pasta_id])).toEqual([['minha', null], ['b', null], ['c', null], ['minha', 'p2']]);
  });
});
