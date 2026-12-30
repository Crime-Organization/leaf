import { describe, expect, it } from 'vitest';
import { blocosDe, moverBlocos, secaoDe, titulosDe } from './blocos';
import { lerTexto } from './leituraDoLeaf';

const mover = (texto: string, qual: number, destino: number, ate = qual) => {
  const linhas = lerTexto(texto);
  return moverBlocos(texto, linhas, blocosDe(linhas), qual, ate, destino);
};
const movido = (...dados: Parameters<typeof mover>) => mover(...dados)?.texto ?? null;

describe('o sumário e as seções', () => {
  const TEXTO = '# Um\na\n\n## Dois **forte**\nb\n\n# Três\n\n';
  it('dado o texto, então o sumário tem os títulos sem os sinais', () => {
    expect(titulosDe(lerTexto(TEXTO), TEXTO)).toEqual([
      { nivel: 1, nome: 'Um', lugar: 2 }, { nivel: 2, nome: 'Dois forte', lugar: 11 }, { nivel: 1, nome: 'Três', lugar: 31 }
    ]);
  });

  it('dado um título, então a seção vai até o próximo do mesmo nível ou maior, sem as linhas vazias do fim', () => {
    const linhas = lerTexto(TEXTO);
    const secao = (n: number) => { const s = secaoDe(linhas, n); return s && TEXTO.slice(s.inicio, s.fim); };
    expect(secao(0)).toBe('\na\n\n## Dois **forte**\nb');
    expect(secao(3)).toBe('\nb');
    expect(secao(6)).toBeNull();
    expect(secao(1)).toBeNull();
  });
});

describe('os blocos', () => {
  it('dada uma tabela, um código ou uma caixa, então cada um é um bloco só; cada item e cada parágrafo é um', () => {
    const linhas = lerTexto('a\nb\n\n| x |\n|---|\n| 1 |\n\n```\nc\n\nd\n```\n> [!NOTE]\n> e\n- f\n- g');
    expect(blocosDe(linhas)).toEqual([
      { de: 0, ate: 0 }, { de: 1, ate: 1 }, { de: 3, ate: 5 }, { de: 7, ate: 11 }, { de: 12, ate: 13 }, { de: 14, ate: 14 }, { de: 15, ate: 15 }
    ]);
  });

  it('dado um título com a seção recolhida, então ele leva a seção', () => {
    const linhas = lerTexto('# Um\na\n\n# Dois');
    expect(blocosDe(linhas, [secaoDe(linhas, 0)!])).toEqual([{ de: 0, ate: 1 }, { de: 3, ate: 3 }]);
  });
});

describe('mudar de lugar', () => {
  it.each([
    ['parágrafos separados', 'a\n\nb\n\nc', 0, 3, 'b\n\nc\n\na'],
    ['parágrafos seguidos', 'a\nb\nc', 2, 0, 'c\na\nb'],
    ['um parágrafo que volta ao começo', 'a\n\nb\n\nc', 1, 0, 'b\n\na\n\nc'],
    ['itens de lista', '- a\n- b\n- c', 0, 2, '- b\n- a\n- c'],
    ['um item para longe da lista', '- a\n- b\n\nx', 0, 3, '- b\n\nx\n\n- a'],
    ['um parágrafo para dentro de uma lista', 'x\n\n- a\n- b', 0, 2, '- a\n\nx\n\n- b'],
    ['uma tabela', '| a |\n|---|\n\nx\ny', 0, 2, 'x\n\n| a |\n|---|\n\ny'],
    ['uma lista numerada', '1. a\n2. b\n3. c', 2, 0, '1. c\n2. a\n3. b'],
    ['um item que sai da lista numerada', '3. a\n4. b\n5. c\n\nx', 0, 4, '3. b\n4. c\n\nx\n\n3. a'],
    ['com linhas vazias nas pontas', '\na\n\nb\n\n', 1, 0, '\nb\n\na\n\n']
  ])('dado o texto com %s, então o bloco muda e as linhas vazias continuam no lugar', (_nome, texto, qual, destino, depois) => {
    expect(movido(texto, qual, destino)).toBe(depois);
  });

  it('dado o mesmo lugar ou um que não existe, então nada muda', () => {
    expect([movido('a\nb', 0, 0), movido('a\nb', 0, 1), movido('a\nb', 0, 3), movido('a\nb', 0, -1)]).toEqual([null, null, null, null]);
  });

  it('dados dois blocos escolhidos, então vão juntos, e diz para onde foi cada lugar', () => {
    const { texto, lugarNovo } = mover('a\n\nb\nc\n\nd', 0, 3, 1)!;
    expect(texto).toBe('c\n\na\n\nb\n\nd');
    expect([0, 3, 5, 8].map(lugarNovo)).toEqual([3, 6, 0, 9]);
  });
});
