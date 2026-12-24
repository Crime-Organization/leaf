import { useMemo, useRef, useState } from 'react';
import { guardarLargura, larguraGuardada } from './arquivos/preferencias';
import { useDocumentos } from './arquivos/useDocumentos';
import type { ApiDoEditor } from './editor/EditorAoVivo';
import { Icone } from './editor/Icone';
import type { NomeDoIcone } from './editor/formatar';
import { documentoNovo } from './regras/arquivoMarkdown';
import { Abas } from './ui/Abas';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';
import { DocumentoNaTela } from './ui/DocumentoNaTela';
import { EscolhaDaLargura } from './ui/EscolhaDaLargura';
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
  const { abas, ativa, pergunta, mudar, mostrar, novo, abrir, salvar, fechar } = useDocumentos(BOAS_VINDAS);
  /** O editor de cada aba. */
  const editores = useRef(new Map<number, ApiDoEditor>());

  const [largura, setLargura] = useState(larguraGuardada);

  const { texto } = abas.find(a => a.numero === ativa)!.documento;
  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  const botoes: { nome: string; icone: NomeDoIcone; aoApertar: () => void }[] = [
    { nome: 'Novo documento', icone: 'novo', aoApertar: novo },
    { nome: 'Abrir arquivo (Ctrl+O)', icone: 'abrir', aoApertar: abrir },
    { nome: 'Salvar (Ctrl+S)', icone: 'salvar', aoApertar: salvar },
    { nome: 'Localizar e substituir (Ctrl+F)', icone: 'lupa', aoApertar: () => editores.current.get(ativa)?.localizar() }
  ];

  return (
    <div className="app" data-largura={largura}>
      <header className="topo">
        <div className="marca">
          <span className="marca-desenho" aria-hidden="true">
            M<i>↓</i>
          </span>
          <span className="marca-nome">Leaf</span>
        </div>
        <Abas abas={abas} ativa={ativa} aoMostrar={mostrar} aoFechar={fechar} />
        <div className="topo-botoes">
          {botoes.map(({ nome: rotulo, icone, aoApertar }) => (
            <button key={rotulo} type="button" className="topo-botao" aria-label={rotulo} title={rotulo} onClick={aoApertar}>
              <Icone nome={icone} />
            </button>
          ))}
          <EscolhaDaLargura
            largura={largura}
            aoEscolher={nova => {
              setLargura(nova);
              guardarLargura(nova);
            }}
          />
        </div>
      </header>

      {/* Todas ficam montadas, e só a ativa à vista: cada uma guarda o cursor, a rolagem e o que dá para desfazer. */}
      {abas.map(({ numero, documento }) => (
        <DocumentoNaTela
          key={numero}
          titulo={documento.titulo}
          texto={documento.texto}
          aVista={numero === ativa}
          aoMudar={mudanca => mudar(numero, mudanca)}
          aoPronto={api => editores.current.set(numero, api)}
        />
      ))}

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
