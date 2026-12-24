import { describe, expect, it } from 'vitest';
import { comoOSemperLe, escondidosNoLeaf, lerTexto, lugarDaChamada, lugarDaNota, marcacoesDoLeaf, pedacosNoLeaf } from './leituraDoLeaf';

const trechos = (texto: string, onde: { inicio: number; fim: number }[]) => onde.map(t => texto.slice(t.inicio, t.fim));
const realces = (texto: string) => lerTexto(texto).flatMap(l => trechos(texto, l.realces));
/** O que a pessoa vê como letra. */
function aVista(texto: string) {
  const sinais = lerTexto(texto).flatMap(escondidosNoLeaf);
  return [...texto].filter((_c, i) => !sinais.some(s => i >= s.inicio && i < s.fim)).join('');
}

describe('marca-texto', () => {
  it.each([
    ['um ==trecho== aqui', ['trecho'], 'um trecho aqui'],
    ['==**forte**==', ['forte'], 'forte'],
    ['~~==a==~~', ['a'], 'a'],
    ['# ==a== e ==b==', ['a', 'b'], 'a e b'],
    ['- [ ] ==a==', ['a'], 'a']
  ])('dado "%s", então o trecho fica marcado e os sinais somem', (texto, marcados, visto) => {
    expect(realces(texto)).toEqual(marcados);
    expect(aVista(texto)).toBe(visto);
  });

  it.each(['a == b', 'a==b==c', '===a===', '==aberto', '`==a==`', '```\n==a==\n```', 'https://a.b/?x==y==', '| ==a== |\n|---|'])(
    'dado "%s", então nada fica marcado', texto => {
      expect(realces(texto)).toEqual([]);
    }
  );

  it('dada uma célula de tabela, então os pedaços dela têm o marca-texto junto com o negrito', () => {
    expect(pedacosNoLeaf('a ==b **c**==')).toEqual([
      { texto: 'a ', marcas: [] }, { texto: 'b ', marcas: ['realce'] }, { texto: 'c', marcas: ['negrito', 'realce'] }
    ]);
  });
});

describe('títulos de nível 4 a 6', () => {
  it.each([[4], [5], [6]])('dado um título de nível %i, então a linha é título e o começo some', nivel => {
    const texto = '#'.repeat(nivel) + ' **a** b';
    expect(lerTexto(texto)[0]).toMatchObject({ tipo: 'titulo', nivel, prefixo: nivel + 1 });
    expect(aVista(texto)).toBe('a b');
  });

  it.each(['####### a', '####a', '```\n#### a\n```'])('dado "%s", então não há título', texto => {
    expect(lerTexto(texto).some(l => l.tipo === 'titulo')).toBe(false);
  });
});

describe('caixa de destaque', () => {
  it('dada uma citação que começa com "[!WARNING]", então as linhas dela formam uma caixa, e a citação seguinte não', () => {
    const linhas = lerTexto('> [!WARNING] Prazo\n> a\n>\n\n> b');
    expect(linhas.map(l => l.caixa && [l.caixa.estilo, l.caixa.rotulo, l.caixa.comeca, l.caixa.acaba])).toEqual([
      ['atencao', 'Atenção', true, false], ['atencao', 'Atenção', false, false], ['atencao', 'Atenção', false, true], undefined, undefined
    ]);
    expect(aVista('> [!WARNING] Prazo')).toBe('Prazo');
  });

  it('dado um tipo do Obsidian ou desconhecido, então a caixa usa a palavra escrita e a cor mais próxima', () => {
    expect(lerTexto('> [!danger]+')[0].caixa).toMatchObject({ estilo: 'cuidado', rotulo: 'Danger' });
    expect(lerTexto('> [!qualquer]')[0].caixa).toMatchObject({ estilo: 'nota', rotulo: 'Qualquer' });
  });

  it('dado o "[!NOTE]" no meio de uma citação, então continua citação', () => {
    expect(lerTexto('> a\n> [!NOTE] b').some(l => l.caixa)).toBe(false);
  });
});

describe('notas de rodapé', () => {
  const texto = 'réu[^1] e `[^2]`\n\n[^1]: a **lei**';

  it('dada uma chamada e a nota dela, então uma sabe onde está a outra, e a chamada tem o texto da nota', () => {
    const linhas = lerTexto(texto);
    expect(lugarDaNota(linhas, '1')).toBe(texto.indexOf('a **lei**'));
    expect(lugarDaChamada(linhas, '1')).toBe('réu[^1]'.length);
    expect(lugarDaNota(linhas, '9')).toBeNull();
    expect(marcacoesDoLeaf(linhas, texto).filter(m => m.tipo === 'chamada')).toEqual([{ tipo: 'chamada', inicio: 3, fim: 7, nome: '1', dica: 'a lei' }]);
  });

  it.each(['`[^1]`', '\\[^1]', '[^1](https://a.b)', '[^ 1]'])('dado "%s", então não há chamada', linha => {
    expect(lerTexto(linha)[0].chamadas).toEqual([]);
  });
});

it('dado um texto com tudo isso, então o que as regras do SEMPER leem tem o mesmo tamanho', () => {
  expect(comoOSemperLe('#### a ==b==\n###### c')).toBe('111. a ~~b~~\n11111. c');
});
