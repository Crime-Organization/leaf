import { useMemo, useState } from 'react';
import { EditorAoVivo } from './editor/EditorAoVivo';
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
  const [texto, setTexto] = useState(TEXTO_DE_BOAS_VINDAS);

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
        <span className="documento-nome">{TITULO_DE_BOAS_VINDAS}</span>
        <span className="selo">Rascunho local</span>
      </header>

      <main className="area">
        <EditorAoVivo texto={texto} aoMudar={setTexto} />
      </main>

      <footer className="pe">
        <span>{palavras} {palavras === 1 ? 'palavra' : 'palavras'}</span>
        <span>{texto.length} caracteres</span>
        <span>{minutos} min de leitura</span>
        <span className="pe-recado">Nada foi gravado ainda — abrir pasta é a próxima etapa</span>
      </footer>
    </div>
  );
}
