// Copiar e colar com a formatação: o que se copia leva o HTML junto, para o Word e o e-mail; e o HTML que vem deles, ou de uma
// página, entra como Markdown.
import type { EditorState, Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import TurndownService from 'turndown';
import { linhaDaPosicao } from '../regras/aoVivo';
import { linkPermitido } from '../regras/formatacao';
import { LITERAL, type LinhaDoLeaf } from '../regras/leituraDoLeaf';
import { documentoEmHtml } from '../regras/paraHtml';
import { escreverTabela, textoDaCelula } from '../regras/tabela';
import { tituloEscolhido } from './tituloJunto';

/** A marca do que foi copiado do próprio Leaf: o Markdown que vem junto é mais fiel que o HTML. */
const DO_LEAF = 'data-leaf';
/** O que os editores de código põem: o texto deles é código, e o HTML são só as cores. */
const DE_CODIGO = 'vscode-editor-data';
/** O que, no HTML, diz que há formatação a aproveitar. */
const FORMATACAO = 'b, strong, i, em, u, s, del, strike, mark, sup, sub, code, pre, a[href], h1, h2, h3, h4, h5, h6, ul, ol, blockquote, table, hr';

/** O estilo escrito num trecho (Google Docs, e-mails) e a etiqueta que diz o mesmo. */
const DO_ESTILO: { etiqueta: string; vale: (estilo: CSSStyleDeclaration) => boolean }[] = [
  { etiqueta: 'strong', vale: e => e.fontWeight === 'bold' || Number(e.fontWeight) >= 600 },
  { etiqueta: 'em', vale: e => e.fontStyle === 'italic' },
  { etiqueta: 's', vale: e => /line-through/.test(e.textDecoration) },
  { etiqueta: 'u', vale: e => /underline/.test(e.textDecoration) },
  { etiqueta: 'sup', vale: e => e.verticalAlign === 'super' },
  { etiqueta: 'sub', vale: e => e.verticalAlign === 'sub' }
];

/** Deixa o HTML do Word e do Google Docs como o das outras páginas. */
function arrumar(corpo: HTMLElement) {
  // O Google Docs embrulha tudo num "b" que não é negrito.
  for (const b of corpo.querySelectorAll<HTMLElement>('b[style], strong[style]')) if (['normal', '400'].includes(b.style.fontWeight)) b.replaceWith(...b.childNodes);
  for (const trecho of corpo.querySelectorAll<HTMLElement>('span[style]')) {
    for (const { etiqueta, vale } of DO_ESTILO) {
      const jaTem = trecho.closest(etiqueta === 'u' ? 'u, a' : etiqueta) || (etiqueta === 'strong' && trecho.closest('b, h1, h2, h3, h4, h5, h6, th'));
      if (jaTem || !vale(trecho.style) || !trecho.textContent?.trim()) continue;
      const nova = corpo.ownerDocument.createElement(etiqueta);
      nova.append(...trecho.childNodes);
      trecho.append(nova);
    }
  }
  // O Word escreve as listas como parágrafos, com a bolinha ou o número num trecho à parte.
  for (const item of corpo.querySelectorAll<HTMLElement>('p[class*="MsoList"]')) {
    const sinal = Array.from(item.querySelectorAll<HTMLElement>('span')).find(s => /mso-list:\s*Ignore/i.test(s.getAttribute('style') ?? ''));
    if (!sinal) continue;
    const tipo = /^\s*\w+[.)]/.test(sinal.textContent ?? '') ? 'ol' : 'ul';
    sinal.remove();
    const li = corpo.ownerDocument.createElement('li');
    li.append(...item.childNodes);
    const antes = item.previousElementSibling;
    if (antes?.hasAttribute('data-do-word') && antes.localName === tipo) {
      antes.append(li);
      item.remove();
    } else {
      const lista = corpo.ownerDocument.createElement(tipo);
      lista.setAttribute('data-do-word', '');
      lista.append(li);
      item.replaceWith(lista);
    }
  }
}

const conversor = new TurndownService({ headingStyle: 'atx', hr: '---', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*', br: '' });
// As letras entram como estão: o Leaf não esconde a barra que protegeria os sinais.
conversor.escape = texto => texto;
conversor.remove(['style', 'script', 'title', 'meta', 'link', 'noscript']);
const cercar = (nome: string, filtro: (keyof HTMLElementTagNameMap | 'strike')[], abre: string, fecha = abre) =>
  conversor.addRule(nome, { filter: filtro as TurndownService.Filter, replacement: dentro => (dentro.trim() ? abre + dentro + fecha : dentro) });
cercar('riscado', ['s', 'del', 'strike'], '~~');
cercar('marcaTexto', ['mark'], '==');
cercar('sublinhado', ['u'], '<u>', '</u>');
cercar('sobrescrito', ['sup'], '<sup>', '</sup>');
cercar('subscrito', ['sub'], '<sub>', '</sub>');
conversor.addRule('link', {
  filter: 'a',
  replacement: (dentro, no) => {
    const endereco = linkPermitido((no as Element).getAttribute('href') ?? '');
    return endereco && dentro.trim() ? `[${dentro.trim()}](${endereco})` : dentro;
  }
});
conversor.addRule('imagem', {
  filter: 'img',
  replacement: (_dentro, no) => {
    const img = no as HTMLImageElement;
    const endereco = linkPermitido(img.getAttribute('src') ?? '');
    return endereco ? `![${img.alt}](${endereco})` : img.alt;
  }
});
/** Os itens ficam num nível só: o Leaf não tem lista dentro de lista. */
conversor.addRule('item', {
  filter: 'li',
  replacement: (dentro, no) => {
    const [texto, ...deDentro] = dentro.trim().split('\n').filter(l => l.trim());
    if (texto === undefined) return '';
    const li = no as HTMLElement;
    const lista = li.parentElement;
    const caixinha = li.querySelector<HTMLInputElement>(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"], :scope > label > input[type="checkbox"]');
    const numero = Number(lista?.getAttribute('start') ?? 1) + Array.from(lista?.children ?? []).filter(i => i.localName === 'li').indexOf(li);
    const sinal = caixinha ? `- [${caixinha.hasAttribute('checked') ? 'x' : ' '}] ` : lista?.localName === 'ol' ? `${numero}. ` : '- ';
    return `${sinal}${[texto.trim(), ...deDentro].join('\n')}\n`;
  }
});
conversor.addRule('tabela', {
  filter: 'table',
  replacement: (dentro, no) => {
    const linhas = Array.from((no as HTMLTableElement).rows, linha => Array.from(linha.cells, c => textoDaCelula(conversor.turndown(c.innerHTML || ' '))));
    const largura = Math.max(0, ...linhas.map(l => l.length));
    // Tabela de uma coluna só é, quase sempre, o jeito de um e-mail arrumar a página.
    if (largura < 2) return `\n\n${dentro.trim()}\n\n`;
    const colunas = Array.from({ length: largura }, () => null);
    return `\n\n${escreverTabela({ colunas, linhas: linhas.map(l => colunas.map((_c, k) => l[k] ?? '')) })}\n\n`;
  }
});
for (const parte of ['tr', 'td', 'th'] as const) conversor.addRule(parte, { filter: parte, replacement: dentro => `\n${dentro.trim()}\n` });

/** O HTML em Markdown, ou null se ele não tem formatação a aproveitar. */
export function deHtml(html: string): string | null {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  if (body.querySelector(`[${DO_LEAF}]`)) return null;
  arrumar(body);
  if (!body.querySelector(FORMATACAO)) return null;
  return conversor.turndown(body).replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() || null;
}

const COMECO_DE_BLOCO = /^(?:#{1,6} |- |\d+\. |> |\||```|---$)/m;

/** O que se cola num ponto do texto: um bloco (título, lista, tabela) não se gruda na linha em que o cursor está. */
function comEspacos({ doc, selection }: EditorState, texto: string): string {
  const { from, to } = selection.main;
  const ultima = texto.slice(texto.lastIndexOf('\n') + 1);
  const antes = COMECO_DE_BLOCO.exec(texto)?.index === 0 && from > doc.lineAt(from).from ? '\n\n' : '';
  const depois = COMECO_DE_BLOCO.test(ultima) && to < doc.lineAt(to).to ? '\n\n' : '';
  return antes + texto + depois;
}

export const colarFormatado = (lerLinhas: (state: EditorState) => LinhaDoLeaf[], lerTitulo: () => string): Extension => {
  function copiar(evento: ClipboardEvent, view: EditorView): boolean {
    const { state } = view;
    const { from, to, empty } = state.selection.main;
    const titulo = tituloEscolhido(state) ? lerTitulo() : '';
    // Sem nada escolhido, o CodeMirror copia a linha; numa célula de tabela, o navegador copia o trecho dela.
    if (!evento.clipboardData || (empty && !titulo) || (evento.target instanceof Element && evento.target.closest('.tabela'))) return false;
    const texto = state.sliceDoc(from, to);
    evento.clipboardData.setData('text/plain', titulo ? `# ${titulo}\n\n${texto}` : texto);
    evento.clipboardData.setData('text/html', `<meta charset="utf-8"><div ${DO_LEAF}>${documentoEmHtml(titulo, texto)}</div>`);
    evento.preventDefault();
    if (evento.type === 'cut') view.dispatch(state.replaceSelection(''), { scrollIntoView: true, userEvent: 'delete.cut' });
    return true;
  }
  return EditorView.domEventHandlers({
    copy: copiar,
    cut: copiar,
    paste: (evento, view) => {
      const { state } = view;
      const dados = evento.clipboardData;
      if (!dados || dados.types.includes(DE_CODIGO) || (evento.target instanceof Element && evento.target.closest('.tabela'))) return false;
      const linhas = lerLinhas(state);
      const html = dados.getData('text/html');
      // No meio de um código, o texto entra como está.
      if (!html || LITERAL.has(linhas[linhaDaPosicao(linhas, state.selection.main.from)].tipo)) return false;
      const texto = deHtml(html);
      if (texto === null) return false;
      evento.preventDefault();
      view.dispatch(state.replaceSelection(comEspacos(state, texto)), { scrollIntoView: true, userEvent: 'input.paste' });
      return true;
    }
  });
};
