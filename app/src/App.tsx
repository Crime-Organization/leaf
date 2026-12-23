import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDocumento } from './arquivos/useDocumento';
import { BarraDeFormatacao } from './editor/BarraDeFormatacao';
import { EditorAoVivo, type ApiDoEditor } from './editor/EditorAoVivo';
import { Icone } from './editor/Icone';
import type { NomeDoIcone } from './editor/formatar';
import { documentoNovo } from './regras/arquivoMarkdown';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';
import { JanelaDePergunta } from './ui/JanelaDePergunta';

const BOAS_VINDAS = documentoNovo(TITULO_DE_BOAS_VINDAS, TEXTO_DE_BOAS_VINDAS);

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
  const { titulo, texto, numero, nome, alterado, pergunta, mudar, novo, abrir, salvar } = useDocumento(BOAS_VINDAS);
  /** O editor, para a barra de formatação. */
  const [api, setApi] = useState<ApiDoEditor | null>(null);

  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  const botoes: { nome: string; icone: NomeDoIcone; aoApertar: () => void }[] = [
    { nome: 'Novo documento', icone: 'novo', aoApertar: novo },
    { nome: 'Abrir arquivo (Ctrl+O)', icone: 'abrir', aoApertar: abrir },
    { nome: 'Salvar (Ctrl+S)', icone: 'salvar', aoApertar: salvar },
    { nome: 'Localizar e substituir (Ctrl+F)', icone: 'lupa', aoApertar: () => api?.localizar() }
  ];

  return (
    <div className="app">
      <header className="topo">
        <div className="marca">
          <span className="marca-desenho" aria-hidden="true">
            M<i>↓</i>
          </span>
          <span className="marca-nome">Leaf</span>
        </div>
        <span className={alterado ? 'selo alterado' : 'selo'} role="status">
          <span className="selo-nome">{nome ?? 'Rascunho'}</span>
          {alterado && ' · não salvo'}
        </span>
        <div className="topo-botoes">
          {botoes.map(({ nome: rotulo, icone, aoApertar }) => (
            <button key={rotulo} type="button" className="topo-botao" aria-label={rotulo} title={rotulo} onClick={aoApertar}>
              <Icone nome={icone} />
            </button>
          ))}
        </div>
      </header>

      {/* A diagramação do SEMPER: o título grande, a barra de formatação logo abaixo e, depois, o texto. */}
      <main className="area">
        <div className="coluna">
          <input
            className="titulo"
            value={titulo}
            onChange={evento => mudar({ titulo: evento.target.value })}
            placeholder="Documento sem título"
            aria-label="Título do documento"
            maxLength={300}
          />
          <BarraDeFormatacao editor={api} />
          <EditorAoVivo key={numero} texto={texto} aoMudar={novoTexto => mudar({ texto: novoTexto })} aoPronto={setApi} />
          {api && createPortal(<BarraDeFormatacao editor={api} noTrecho />, api.lugarDaBarra)}
        </div>
      </main>

      <footer className="pe">
        <span>
          {palavras} {palavras === 1 ? 'palavra' : 'palavras'}
        </span>
        <span>{texto.length} caracteres</span>
        <span>{minutos} min de leitura</span>
      </footer>
      {pergunta && <JanelaDePergunta key={pergunta.numero} pergunta={pergunta} aoResponder={pergunta.responder} />}
    </div>
  );
}
