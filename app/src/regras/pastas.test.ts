import { describe, expect, it } from 'vitest';
import { arvoreDePastas, caminhosEscritos, type NoDaPasta, type Pasta } from './pastas';

const pasta = (id: string, pasta_mae_id: string | null = null, nome = id): Pasta => ({ id, nome, pasta_mae_id });
const escrita = (nos: NoDaPasta[]): string => nos.map(n => n.pasta.id + (n.filhas.length ? `(${escrita(n.filhas)})` : '')).join(' ');

describe('as pastas do SEMPER', () => {
  it('dada a lista plana, então a árvore sai em ordem alfabética, sem olhar maiúsculas nem acentos', () => {
    expect(escrita(arvoreDePastas([pasta('z'), pasta('e', null, 'Época'), pasta('a', 'z'), pasta('f', null, 'Final')]))).toBe('e f z(a)');
  });

  it('dada uma mãe que não veio ou um ciclo, então nenhuma pasta some nem se repete', () => {
    expect(escrita(arvoreDePastas([pasta('a', 'sumiu'), pasta('b', 'c'), pasta('c', 'b')]))).toBe('a b(c)');
  });

  it('dada uma pasta dentro da outra, então o caminho escrito mostra as duas', () => {
    expect(caminhosEscritos([pasta('b', 'a', 'Modelos'), pasta('a', null, 'Escritório')]).map(c => c.caminho)).toEqual(['Escritório', 'Escritório › Modelos']);
  });
});
