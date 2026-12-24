import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { guardar, LARGURA, preferida, TEMA } from './arquivos/preferencias';
import { useDocumentos } from './arquivos/useDocumentos';
import type { ApiDoEditor } from './editor/EditorAoVivo';
import { documentoNovo, lerDocumento } from './regras/arquivoMarkdown';
import { Abas } from './ui/Abas';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';
import { DocumentoNaTela } from './ui/DocumentoNaTela';
import { Endereco } from './ui/Endereco';
import { JanelaDePergunta } from './ui/JanelaDePergunta';
import MANUAL from './ui/manual.md?raw';
import { MenuDoLeaf, type ItemDoMenu } from './ui/MenuDoLeaf';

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
  const { abas, ativa, pergunta, mudar, mostrar, novo, abrir, abrirDoLeaf, salvar, salvarComo, fechar } = useDocumentos(BOAS_VINDAS);
  /** O editor de cada aba. */
  const editores = useRef(new Map<number, ApiDoEditor>());

  const [largura, setLargura] = useState(() => preferida(LARGURA));
  const [tema, setTema] = useState(() => preferida(TEMA));
  // Antes de a tela aparecer, para ela não piscar na outra cor.
  useLayoutEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);

  const aVista = abas.find(a => a.numero === ativa)!;
  const { texto } = aVista.documento;
  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  const itensDoMenu: ItemDoMenu[] = [
    { nome: 'Abrir arquivo', atalho: 'Ctrl+O', icone: 'abrir', aoApertar: abrir },
    { nome: 'Salvar', atalho: 'Ctrl+S', icone: 'salvar', aoApertar: salvar },
    { nome: 'Salvar como', atalho: 'F12', icone: 'salvarComo', aoApertar: salvarComo },
    { nome: 'Localizar e substituir', atalho: 'Ctrl+F', icone: 'lupa', aoApertar: () => editores.current.get(ativa)?.localizar() },
    { nome: 'Manual de uso', icone: 'manual', aoApertar: () => abrirDoLeaf(lerDocumento(MANUAL, 'Manual do Leaf')) }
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
        <Abas abas={abas} ativa={ativa} aoMostrar={mostrar} aoFechar={fechar} aoCriar={novo} />
        <MenuDoLeaf
          itens={itensDoMenu}
          largura={largura}
          aoEscolherLargura={nova => {
            setLargura(nova);
            guardar(LARGURA, nova);
          }}
          tema={tema}
          aoEscolherTema={novo => {
            setTema(novo);
            guardar(TEMA, novo);
          }}
        />
      </header>
      <Endereco aberto={aVista} />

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
