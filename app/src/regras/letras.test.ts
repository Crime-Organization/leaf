import { describe, expect, it } from 'vitest';
import { lerLetras, NaoEhTexto } from './letras';

describe('os bytes em letras', () => {
  it.each([
    ['UTF-8', [0x61, 0xc3, 0xa7], 'aç', false],
    ['UTF-8 com a marca do começo', [0xef, 0xbb, 0xbf, 0x61], '\uFEFFa', false],
    ['ANSI do Windows', [0x61, 0xe7, 0xe3, 0x6f, 0x20, 0x93, 0x80, 0x94], 'ação “€”', true],
    ['UTF-16', [0xff, 0xfe, 0x61, 0, 0xe7, 0], 'aç', true],
    ['UTF-16 ao contrário', [0xfe, 0xff, 0, 0x61, 0, 0xe7], 'aç', true],
    ['nada', [], '', false]
  ])('dado um arquivo em %s, então as letras saem certas', (_nome, bytes, texto, antigo) => {
    expect(lerLetras(new Uint8Array(bytes))).toEqual({ texto, antigo });
  });

  it('dado um arquivo que não é texto, então é recusado', () => {
    expect(() => lerLetras(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0xff]))).toThrow(NaoEhTexto);
  });
});
