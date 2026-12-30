import { describe, expect, it } from 'vitest';
import { aplicarRegra, comecarLink, ITENS_DA_BARRA, rotuloDe, teclaDe, terminarLink } from './formatar';
import { alternarMarca } from '../regras/formatacao';

describe('ITENS_DA_BARRA', () => {
  it('dada a barra, então ela tem os nove botões do SEMPER, na mesma ordem, e depois os do Leaf', () => {
    expect(ITENS_DA_BARRA.map(rotuloDe)).toEqual([
      'Negrito (Ctrl+B)',
      'Itálico (Ctrl+I)',
      'Cabeçalho (Ctrl+Shift+2)',
      'Lista (Ctrl+Shift+8)',
      'Lista numerada (Ctrl+Shift+7)',
      'Lista de tarefas (Ctrl+Shift+9)',
      'Citação (Ctrl+Shift+.)',
      'Código (Ctrl+E)',
      'Link (Ctrl+K)',
      'Riscado (Ctrl+Shift+X)',
      'Marca-texto (Ctrl+Shift+H)',
      'Nota de rodapé (Ctrl+Shift+F)', 'Sublinhado (Ctrl+U)', 'Sobrescrito (Ctrl+Shift+6)', 'Subscrito (Ctrl+Shift+5)', 'Limpar formatação (Ctrl+\\)'
    ]);
  });

  it('dada a barra, então só o Link não tem regra própria', () => {
    const semRegra = ITENS_DA_BARRA.filter(item => !item.regra).map(rotuloDe);
    expect(semRegra).toEqual(['Link (Ctrl+K)']);
  });
});

describe('os atalhos', () => {
  it('dados os itens, então nenhum atalho se repete, e o CodeMirror os entende', () => {
    const teclas = ITENS_DA_BARRA.map(teclaDe);
    expect(new Set(teclas).size).toBe(teclas.length);
    expect(teclas).toContain('Mod-Shift-x');
    expect(teclas).toContain('Mod-Shift-.');
  });
});

describe('aplicarRegra com o negrito', () => {
  it('dado um trecho escolhido, então a marca entra em volta e o trecho continua escolhido', () => {
    const r = aplicarRegra('um texto aqui', 3, 8, e => alternarMarca(e, 'negrito'));
    expect(r.texto).toBe('um **texto** aqui');
    expect(r.texto.slice(r.inicio, r.fim)).toBe('texto');
  });

  it('dado um trecho que já está em negrito, então a marca sai', () => {
    const r = aplicarRegra('um **texto** aqui', 5, 10, e => alternarMarca(e, 'negrito'));
    expect(r.texto).toBe('um texto aqui');
  });

  it('dado nada escolhido, então entram as duas marcas e o cursor fica no meio', () => {
    const r = aplicarRegra('a', 1, 1, e => alternarMarca(e, 'negrito'));
    expect(r.texto).toBe('a****');
    expect(r.inicio).toBe(3);
    expect(r.fim).toBe(3);
  });

  it('dado um espaço sobrando nas pontas, então ele fica fora da marca', () => {
    const r = aplicarRegra('x  palavra  y', 1, 12, e => alternarMarca(e, 'italico'));
    expect(r.texto).toBe('x  *palavra*  y');
  });
});

describe('o Link', () => {
  const escolha = (texto: string, inicio: number, fim: number) => ({ texto, inicio, fim });

  it('dado um trecho sem link, então é preciso pedir o endereço', () => {
    expect(comecarLink(escolha('um texto', 3, 8)).tipo).toBe('pedir');
  });

  it('dado um trecho que já é link, então o botão tira o link, sem perguntar nada', () => {
    const resultado = comecarLink(escolha('um [texto](https://a.com) aqui', 3, 8));
    expect(resultado.tipo).toBe('tirar');
  });

  it('dado um endereço bom, então o trecho vira link (com a barra final que a regra normaliza)', () => {
    const resultado = terminarLink(escolha('um texto aqui', 3, 8), 'https://exemplo.com');
    expect(resultado.tipo).toBe('por');
    // linkPermitido() completa o endereço: "https://exemplo.com" fica "https://exemplo.com/".
    if (resultado.tipo === 'por') expect(resultado.escolha.texto).toContain('[texto](https://exemplo.com/)');
  });

  it('dado um endereço perigoso, então nada muda e a pessoa é avisada', () => {
    const resultado = terminarLink(escolha('um texto aqui', 3, 8), 'javascript:alert(1)');
    expect(resultado.tipo).toBe('recusado');
  });
});
