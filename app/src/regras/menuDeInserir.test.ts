import { describe, expect, it } from 'vitest';
import { linhasAoVivo } from './aoVivo';
import { itensDoMenu, ITENS_DO_MENU } from './menuDeInserir';

/** Aplica o item com o cursor no "¦" do texto, e devolve o texto novo com o cursor marcado do mesmo jeito. */
function aplicar(nome: string, comCursor: string) {
  const inicio = comCursor.indexOf('¦');
  const r = ITENS_DO_MENU.find(i => i.nome === nome)!.aplicar({ texto: comCursor.replace('¦', ''), inicio, fim: inicio });
  return r.texto.slice(0, r.inicio) + '¦' + r.texto.slice(r.inicio);
}

describe('itensDoMenu', () => {
  it('dada a busca vazia, então vêm todos', () => {
    expect(itensDoMenu('')).toEqual(ITENS_DO_MENU);
  });

  it('dada uma busca sem acento, então acha pelo começo de qualquer palavra', () => {
    expect(itensDoMenu('titu').map(i => i.nome)).toEqual(['Título 1', 'Título 2', 'Título 3', 'Título 4', 'Título 5', 'Título 6']);
    expect(itensDoMenu('NUMER').map(i => i.nome)).toEqual(['Lista numerada']);
    expect(itensDoMenu('xyz')).toEqual([]);
  });
});

describe('o que cada item faz', () => {
  it('dada uma linha escrita, quando escolho um começo de linha, então ele troca o que havia', () => {
    expect(aplicar('Título 1', 'uma linha¦')).toBe('# uma linha¦');
    expect(aplicar('Lista de tarefas', '- um¦ item')).toBe('- [ ] um¦ item');
    expect(aplicar('Texto comum', 'a\n## b¦')).toBe('a\nb¦');
  });

  it('dado um título 4, quando escolho outro começo, então ele troca os "####" inteiros', () => {
    expect(aplicar('Título 1', '#### a¦')).toBe('# a¦');
    expect(aplicar('Título 6', '- a¦')).toBe('###### a¦');
  });

  it('dada uma linha, quando escolho uma caixa, então a linha vai para dentro dela, separada do resto', () => {
    expect(aplicar('Caixa: Nota', 'antes\npra¦zo\ndepois')).toBe('antes\n\n> [!NOTE]\n> pra¦zo\n\ndepois');
    expect(aplicar('Caixa: Dica', '¦')).toBe('> [!TIP]\n> ¦\n');
  });

  it('dada uma caixa, quando escolho outra na primeira linha, então só o tipo muda', () => {
    expect(aplicar('Caixa: Cuidado', '> [!note]- Prazo¦\n> a')).toBe('> [!CAUTION]- Prazo¦\n> a');
  });

  it('dada uma palavra e um espaço, quando ponho a nota de rodapé, então o número cola na palavra e o cursor vai para a nota', () => {
    expect(aplicar('Nota de rodapé', 'réu ¦ citado')).toBe('réu[^1] citado\n\n[^1]: ¦');
  });

  it('dada a linha vazia no meio do texto, quando ponho a divisória, então há linha em branco em volta e o cursor vai para depois', () => {
    expect(aplicar('Linha divisória', 'antes\n¦\ndepois')).toBe('antes\n\n---\n¦\ndepois');
  });

  it('dada uma linha escrita, quando ponho o bloco de código, então ele entra depois dela, com o cursor dentro', () => {
    expect(aplicar('Bloco de código', 'antes¦')).toBe('antes\n\n```\n¦\n```\n');
  });

  it('dado o texto vazio, quando ponho a tabela, então ela é lida como tabela e sobra uma linha depois', () => {
    const texto = aplicar('Tabela', '¦').replace('¦', '');
    expect(linhasAoVivo(texto).map(l => l.tipo)).toEqual(['tabela', 'tabela', 'tabela', 'texto']);
  });
});
