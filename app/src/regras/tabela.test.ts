import { describe, expect, it } from 'vitest';
import {
  alinharColuna, escreverTabela, lerTabela, moverColuna, moverLinha, mudarCelula, porColuna, porLinha, tirarColuna, tirarLinha
} from './tabela';

const TEXTO = '| Nome | Valor |\n| :--- | ---: |\n| a | 1 |';
const tabela = () => lerTabela(TEXTO)!;

describe('lerTabela e escreverTabela', () => {
  it('dada uma tabela, quando é lida e escrita, então fica igual, com o alinhamento', () => {
    expect(escreverTabela(tabela())).toBe(TEXTO);
  });

  it('dada uma linha com células a menos, então as que faltam ficam vazias', () => {
    expect(lerTabela('| a | b |\n|---|---|\n| 1 |')?.linhas).toEqual([['a', 'b'], ['1', '']]);
  });

  it('dado um texto comum, então não há tabela', () => {
    expect(lerTabela('só | texto')).toBeNull();
  });

  it('dada uma célula com "|" e quebra de linha, quando é escrita e lida, então continua uma célula só', () => {
    const escrita = escreverTabela(mudarCelula(tabela(), 1, 0, 'x | y\nz'));
    expect(escrita).toContain('| x \\| y z | 1 |');
    expect(lerTabela(escrita)?.linhas[1]).toEqual(['x | y z', '1']);
  });

  it('dada uma tabela toda vazia, quando é escrita, então continua sendo tabela', () => {
    const vazia = { colunas: [null], linhas: [[''], ['']] };
    expect(lerTabela(escreverTabela(vazia))).toEqual(vazia);
  });
});

describe('as linhas e as colunas', () => {
  it('quando ponho uma linha ou uma coluna, então ela entra vazia logo depois', () => {
    expect(porLinha(tabela(), 0).linhas).toEqual([['Nome', 'Valor'], ['', ''], ['a', '1']]);
    expect(porColuna(tabela(), 0)).toEqual({ colunas: ['esquerda', null, 'direita'], linhas: [['Nome', '', 'Valor'], ['a', '', '1']] });
  });

  it('quando tiro uma linha ou uma coluna, então o resto fica', () => {
    expect(tirarLinha(tabela(), 1)?.linhas).toEqual([['Nome', 'Valor']]);
    expect(tirarColuna(tabela(), 0)).toEqual({ colunas: ['direita'], linhas: [['Valor'], ['1']] });
  });

  it('quando mudo uma linha ou uma coluna de lugar, então o resto acompanha, e o cabeçalho não sai', () => {
    const tres = porLinha(porLinha(tabela(), 1), 1);
    expect(moverLinha(tres, 1, 3)?.linhas).toEqual([['Nome', 'Valor'], ['', ''], ['', ''], ['a', '1']]);
    expect([moverLinha(tres, 0, 1), moverLinha(tres, 1, 0), moverLinha(tres, 3, 4), moverLinha(tres, 1, 1)]).toEqual([null, null, null, null]);
    expect(moverColuna(tabela(), 0, 1)).toEqual({ colunas: ['direita', 'esquerda'], linhas: [['Valor', 'Nome'], ['1', 'a']] });
    expect([moverColuna(tabela(), 0, -1), moverColuna(tabela(), 1, 2)]).toEqual([null, null]);
  });

  it('quando alinho uma coluna, então só ela muda, e repetir volta ao padrão', () => {
    expect(alinharColuna(tabela(), 0, 'centro').colunas).toEqual(['centro', 'direita']);
    expect(alinharColuna(tabela(), 0, 'esquerda').colunas).toEqual([null, 'direita']);
  });

  it('dada a última linha ou a última coluna, quando a tiro, então não sobra tabela', () => {
    expect(tirarLinha({ colunas: [null], linhas: [['a']] }, 0)).toBeNull();
    expect(tirarColuna({ colunas: [null], linhas: [['a']] }, 0)).toBeNull();
  });
});
