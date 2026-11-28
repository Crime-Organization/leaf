import { describe, expect, it } from 'vitest';
import { contarPalavras, minutosDeLeitura } from './App';

describe('contarPalavras', () => {
  it('dado um texto com três palavras, então conta três', () => {
    expect(contarPalavras('uma duas três')).toBe(3);
  });

  it('dado um texto com espaços e quebras sobrando, então não conta palavra vazia', () => {
    expect(contarPalavras('  uma   duas \n\n três  ')).toBe(3);
  });

  it('dado um texto vazio, então conta zero', () => {
    expect(contarPalavras('')).toBe(0);
    expect(contarPalavras('   ')).toBe(0);
  });
});

describe('minutosDeLeitura', () => {
  it('dado nenhuma palavra, então zero minuto', () => {
    expect(minutosDeLeitura(0)).toBe(0);
  });

  it('dado menos que uma página, então arredonda para cima e diz um minuto', () => {
    expect(minutosDeLeitura(1)).toBe(1);
    expect(minutosDeLeitura(200)).toBe(1);
  });

  it('dado duas páginas, então diz dois minutos', () => {
    expect(minutosDeLeitura(201)).toBe(2);
    expect(minutosDeLeitura(400)).toBe(2);
  });
});
