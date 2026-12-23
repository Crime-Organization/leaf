import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarraDeFormatacao } from './editor/BarraDeFormatacao';
import { EditorAoVivo, type ApiDoEditor } from './editor/EditorAoVivo';
import { Icone } from './editor/Icone';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';

/** Quantas palavras há no texto (espaços em branco separam palavras). */
export function contarPalavras(texto: string): number {
  const limpo = texto.trim();
  return limpo ? limpo.split(/\s+/).length : 0;
}

/** Quantos minutos de leitura, na conta de 200 palavras por minuto (arredondada para cima). */
const PALAVRAS_POR_MINUTO = 200;
export function minutosDeLeitura(palavras: number): number {
  return Math.ceil(palavras / PALAVRAS_POR_MINUTO);
}

export default function App() {
  const [titulo, setTitulo] = useState(TITULO_DE_BOAS_VINDAS);
  const [texto, setTexto] = useState(TEXTO_DE_BOAS_VINDAS);
  /** O editor, para a barra de formatação. */
  const [api, setApi] = useState<ApiDoEditor | null>(null);

  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  return (
    <div className="app">
      <header className="topo">
        <div className="marca">
          <span className="marca-desenho" aria-hidden="true">
            M<i>↓</i>
          </span>
          <span className="marca-nome">Leaf</span>
        </div>
        <span className="selo">Rascunho local</span>
        <button
          type="button"
          className="topo-botao"
          aria-label="Localizar e substituir (Ctrl+F)"
          title="Localizar e substituir (Ctrl+F)"
          onClick={() => api?.localizar()}
        >
          <Icone nome="lupa" />
        </button>
      </header>

      {/* A diagramação do SEMPER: o título grande, a barra de formatação logo abaixo e, depois, o texto. */}
      <main className="area">
        <div className="coluna">
          <input
            className="titulo"
            value={titulo}
            onChange={evento => setTitulo(evento.target.value)}
            placeholder="Documento sem título"
            aria-label="Título do documento"
            maxLength={300}
          />
          <BarraDeFormatacao editor={api} />
          <EditorAoVivo texto={texto} aoMudar={setTexto} aoPronto={setApi} />
          {api && createPortal(<BarraDeFormatacao editor={api} noTrecho />, api.lugarDaBarra)}
        </div>
      </main>

      <footer className="pe">
        <span>
          {palavras} {palavras === 1 ? 'palavra' : 'palavras'}
        </span>
        <span>{texto.length} caracteres</span>
        <span>{minutos} min de leitura</span>
        <span className="pe-recado">Nada foi gravado ainda — abrir pasta é a próxima etapa</span>
      </footer>
    </div>
  );
}
