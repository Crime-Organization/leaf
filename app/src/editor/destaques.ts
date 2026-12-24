// O que o texto e as células da tabela têm em comum: as classes dos trechos destacados e o clique que abre o link.
import type { PedacoDoLeaf } from '../regras/leituraDoLeaf';

/** O prefixo das classes dos trechos e dos desenhos (as cores e os tamanhos ficam em estilo.css). */
export const CLASSE = 'ao-vivo-';
/** O link de e-mail abre no programa de e-mail, e não numa aba. */
const DE_EMAIL = 'mailto:';

/** As classes de um trecho destacado (negrito, itálico, tachado, marca-texto, código, link). */
export const classesDoDestaque = (marcas: PedacoDoLeaf['marcas'], link?: string) =>
  [...marcas, ...(link ? ['link'] : [])].map(m => CLASSE + m).join(' ');

/** O que o link leva no elemento, para o clique achar o endereço. A regra só marca endereço permitido. */
export const atributosDoLink = (link: string) => ({ 'data-endereco': link, title: 'Ctrl+clique para abrir o link' });

/** Ctrl+clique (ou Cmd+clique) abre o link; o clique simples põe o cursor nele. Diz se abriu. */
export function abrirLinkDoClique(evento: MouseEvent): boolean {
  if (!evento.ctrlKey && !evento.metaKey) return false;
  const endereco = evento.target instanceof Element && evento.target.closest('[data-endereco]')?.getAttribute('data-endereco');
  if (!endereco) return false;
  evento.preventDefault();
  if (endereco.startsWith(DE_EMAIL)) window.location.assign(endereco);
  else window.open(endereco, '_blank', 'noopener,noreferrer');
  return true;
}
