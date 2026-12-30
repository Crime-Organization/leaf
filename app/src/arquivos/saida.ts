// O documento para fora do Leaf: a página .html, o PDF e o papel.
import { documentoEmHtml, paginaEmHtml } from '../regras/paraHtml';
import { salvarComo } from './arquivos';
import ESTILO from './folha.css?raw';
import { escolherOndeSalvar, gravarPdf } from './nativos';

export type Formato = 'html' | 'pdf';

/** Põe na página, sem aparecer na tela, o documento como sai no papel (estilo.css mostra só ele ao imprimir). */
function porFolha(titulo: string, texto: string): () => void {
  const folha = document.createElement('div');
  folha.className = 'folha';
  folha.innerHTML = documentoEmHtml(titulo, texto);
  const estilo = document.createElement('style');
  estilo.textContent = ESTILO;
  const antes = document.title;
  document.title = titulo.trim() || antes;   // é o nome que o navegador sugere para o PDF
  document.head.append(estilo);
  document.body.append(folha);
  return () => {
    folha.remove();
    estilo.remove();
    document.title = antes;
  };
}

export function imprimir(titulo: string, texto: string) {
  window.addEventListener('afterprint', porFolha(titulo, texto), { once: true });
  window.print();
}

export const EXPORTAR: Record<Formato, (nome: string, titulo: string, texto: string) => Promise<unknown>> = {
  html: (nome, titulo, texto) => salvarComo(nome, paginaEmHtml(titulo, texto, ESTILO)),
  // Só no Leaf instalado. No navegador, quem faz o PDF é a janela de imprimir.
  pdf: async (nome, titulo, texto) => {
    const caminho = await escolherOndeSalvar(nome);
    if (caminho === null) return;
    const tirarFolha = porFolha(titulo, texto);
    try {
      await gravarPdf(caminho);
    } finally {
      tirarFolha();
    }
  }
};
