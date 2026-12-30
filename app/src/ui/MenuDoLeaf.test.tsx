import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { ITENS_DA_BARRA } from '../editor/formatar';
import ESTILO from '../estilo.css?raw';
import { version } from '../../package.json';
import MANUAL from './manual.md?raw';
import { editorNaTela } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';
import { guardar, LARGURA, preferida, SUMARIO } from '../arquivos/preferencias';

beforeEach(() => {
  localStorage.clear();
  simularJanelas();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const opcao = (nome: string) => screen.getByRole<HTMLInputElement>('radio', { name: nome, hidden: true });

describe('o menu e o "+"', () => {
  it('dado o alto da tela, então abrir, salvar, salvar como, localizar, o manual e o sobre ficam dentro do menu', () => {
    render(<App />);
    const painel = document.getElementById(screen.getByRole('button', { name: 'Menu' }).getAttribute('popovertarget')!)!;
    expect(Array.from(painel.querySelectorAll('button'), b => b.getAttribute('aria-label'))).toEqual([
      'Abrir arquivo (Ctrl+O)', 'Salvar (Ctrl+S)', 'Salvar como (F12)', 'Imprimir (Ctrl+P)', 'Exportar em HTML', 'Localizar e substituir (Ctrl+F)',
      'Mostrar o sumário (Ctrl+Shift+E)', 'Manual de uso', 'Sobre o Leaf'
    ]);
  });

  it('dado o "+" ao lado das abas, quando o aperto, então abre outra aba, já à vista', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo documento' }));
    const abas = screen.getByRole('navigation', { name: 'Documentos abertos' });
    expect(abas.querySelectorAll('.aba')).toHaveLength(2);
    expect(abas.querySelector('[aria-current]')!.getAttribute('aria-label')).toBe('Documento sem título');
  });
});

describe('o sobre', () => {
  it('dado o menu, quando peço "Sobre o Leaf", então vejo a marca, a versão, o autor e a licença, e consigo fechar', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Sobre o Leaf', hidden: true }));
    const janela = screen.getByRole('dialog', { name: 'Sobre o Leaf' });
    for (const dado of [version, 'Mateus Freitas Gonçalves', 'AGPL-3.0']) expect(janela.textContent).toContain(dado);
    expect(within(janela).getByRole('img', { name: 'Leaf' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('o manual', () => {
  const manual = () => screen.getByRole('button', { name: 'Manual de uso', hidden: true });

  it('dado o menu, quando peço o manual duas vezes, então ele abre numa aba só', () => {
    render(<App />);
    fireEvent.click(manual());
    fireEvent.click(manual());
    const abas = screen.getByRole('navigation', { name: 'Documentos abertos' });
    expect(Array.from(abas.querySelectorAll('.aba-nome'), a => a.getAttribute('aria-label'))).toEqual(['Bem-vindo ao Leaf', 'Manual do Leaf']);
    expect(screen.getByRole('group', { name: 'Endereço do arquivo' }).textContent).toBe('Leaf / Manual do Leaf');
  });

  it('dadas as opções de formatar e de inserir, então o manual fala de todas, com o atalho certo', () => {
    for (const { nome, atalho } of ITENS_DA_BARRA) expect(MANUAL).toContain(`| ${nome} | ${atalho} |`);
    for (const nome of ['Tabela', 'Bloco de código', 'Linha divisória', 'Texto comum', 'Citação']) expect(MANUAL).toContain(`| ${nome} |`);
  });
});

describe('o sumário', () => {
  it('dado o texto com títulos, quando mostro o sumário e clico num, então o cursor vai até ele', () => {
    render(<App />);
    expect(screen.queryByRole('navigation', { name: 'Sumário' })).toBeNull();
    fireEvent.keyDown(document.body, { key: 'E', ctrlKey: true, shiftKey: true });
    const sumario = screen.getByRole('navigation', { name: 'Sumário' });
    fireEvent.click(within(sumario).getByRole('button', { name: 'Títulos' }));
    const { doc, selection } = editorNaTela().state;
    expect(doc.lineAt(selection.main.head).text).toBe('## Títulos');
  });

  it('dado o sumário à vista, quando o escondo pelo menu, então ele some e a escolha fica guardada', () => {
    guardar(SUMARIO, 'ligado');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Esconder o sumário (Ctrl+Shift+E)', hidden: true }));
    expect(screen.queryByRole('navigation', { name: 'Sumário' })).toBeNull();
    expect(preferida(SUMARIO)).toBe('desligado');
  });
});

describe('a largura do texto', () => {
  it('dada a primeira vez, então a largura é a normal', () => {
    render(<App />);
    expect(opcao('Normal').checked).toBe(true);
  });

  it('dada outra largura, quando a escolho e abro o Leaf de novo, então ela continua', () => {
    const { container } = render(<App />);
    fireEvent.click(opcao('Larga'));
    expect(container.querySelector('[data-largura="larga"]')).not.toBeNull();
    cleanup();
    render(<App />);
    expect(opcao('Larga').checked).toBe(true);
  });

  it('dado um valor guardado que não existe mais, então vale a normal', () => {
    localStorage.setItem('leaf-largura', 'gigante');
    expect(preferida(LARGURA)).toBe('normal');
  });

  it('dado um navegador que não deixa guardar, então nada quebra e vale a normal', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('negado'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('negado'); });
    expect(() => guardar(LARGURA, 'larga')).not.toThrow();
    expect(preferida(LARGURA)).toBe('normal');
  });
});

describe('o tema', () => {
  it('dado o escuro escolhido e o escuro do aparelho, então as cores são as mesmas', () => {
    const coresDe = (seletor: string) => {
      const bloco = ESTILO.slice(ESTILO.indexOf(`${seletor} {`));
      return bloco.slice(0, bloco.indexOf('}')).match(/--[\w-]+: [^;]+/g);
    };
    const doAparelho = coresDe(":root:not([data-tema='claro'])");
    expect(doAparelho).toContain('--faixa: #262521');
    expect(coresDe(":root[data-tema='escuro']")).toEqual(doAparelho);
  });

  const temaDaTela = () => document.documentElement.dataset.tema;

  it('dada a primeira vez, então o tema é o do aparelho', () => {
    render(<App />);
    expect(opcao('Automático').checked).toBe(true);
    expect(temaDaTela()).toBe('automatico');
  });

  it('dado outro tema, quando o escolho e abro o Leaf de novo, então ele continua', () => {
    render(<App />);
    fireEvent.click(opcao('Escuro'));
    expect(temaDaTela()).toBe('escuro');
    cleanup();
    render(<App />);
    expect(opcao('Escuro').checked).toBe(true);

    fireEvent.click(opcao('Automático'));
    expect(temaDaTela()).toBe('automatico');
  });
});

describe('a letra e o corretor', () => {
  const escolher = (nome: string, opcao: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: nome, hidden: true }), { target: { value: within(screen.getByRole('combobox', { name: nome, hidden: true })).getByRole<HTMLOptionElement>('option', { name: opcao, hidden: true }).value } });

  it('dada outra letra, outro tamanho e outro espaço, quando abro o Leaf de novo, então eles continuam', () => {
    render(<App />);
    escolher('Letra', 'Com serifa');
    escolher('Tamanho da letra', 'Grande');
    escolher('Espaço entre linhas', 'Folgado');
    cleanup();
    const { container } = render(<App />);
    expect(container.querySelector('[data-fonte="serifa"][data-tamanho="grande"][data-espaco="folgado"]')).not.toBeNull();
  });

  it('dado o corretor, então ele vale no título e no texto, menos no código, e dá para desligar', () => {
    render(<App />);
    const titulo = screen.getByRole('textbox', { name: 'Título do documento' });
    expect(titulo.getAttribute('spellcheck')).toBe('true');
    expect(editorNaTela().contentDOM.getAttribute('spellcheck')).toBe('true');
    act(() => editorNaTela().dispatch({ changes: { from: 0, insert: '```\ncodigo\n```\n' } }));
    expect(screen.getByText('codigo').closest('[spellcheck]')!.getAttribute('spellcheck')).toBe('false');
    escolher('Corretor ortográfico', 'Desligado');
    expect(titulo.getAttribute('spellcheck')).toBe('false');
    expect(editorNaTela().contentDOM.getAttribute('spellcheck')).toBe('false');
  });
});
