import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { version } from '../package.json';
import { guardado, guardar, LARGURA, preferida, TEMA, VERSAO_VISTA } from './arquivos/preferencias';
import { aoBaixarVersaoNova, instalado, mostrarNaPasta, novaJanela, telaCheia } from './arquivos/nativos';
import { useDocumentos, type Aberto } from './arquivos/useDocumentos';
import type { ApiDoEditor } from './editor/EditorAoVivo';
import { documentoNovo, lerDocumento } from './regras/arquivoMarkdown';
import { Abas } from './ui/Abas';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';
import { BotoesDaJanela } from './ui/BotoesDaJanela';
import { DocumentoNaTela } from './ui/DocumentoNaTela';
import { Endereco } from './ui/Endereco';
import { JanelaDePergunta } from './ui/JanelaDePergunta';
import MANUAL from './ui/manual.md?raw';
import { MenuDoLeaf, type ItemDoMenu } from './ui/MenuDoLeaf';
import { SalvamentoAutomatico } from './ui/SalvamentoAutomatico';
import { SobreOLeaf } from './ui/SobreOLeaf';
import { useAtalhos } from './ui/useAtalhos';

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
  const [versaoVista] = useState(() => guardado(VERSAO_VISTA));
  useEffect(() => guardar(VERSAO_VISTA, version), []);
  const documentos = useDocumentos(versaoVista === version ? null : BOAS_VINDAS);
  const { abas, ativa, pergunta, mudar, mostrar, mover, novo, abrir, abrirDoLeaf, salvar, salvarComo, fechar } = documentos;
  useAtalhos(documentos);
  /** O editor de cada aba. */
  const editores = useRef(new Map<number, ApiDoEditor>());

  const [largura, setLargura] = useState(() => preferida(LARGURA));
  const [tema, setTema] = useState(() => preferida(TEMA));
  // Antes de a tela aparecer, para ela não piscar na outra cor.
  useLayoutEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);
  const [versaoNova, setVersaoNova] = useState<string | null>(null);
  useEffect(() => (instalado() ? aoBaixarVersaoNova(setVersaoNova) : undefined), []);
  const [sobre, setSobre] = useState(false);
  const [salvamento, setSalvamento] = useState(false);
  // O que se escolhe numa janela vale também nas outras.
  useEffect(() => {
    const aoMudarEmOutra = () => {
      setLargura(preferida(LARGURA));
      setTema(preferida(TEMA));
    };
    window.addEventListener('storage', aoMudarEmOutra);
    return () => window.removeEventListener('storage', aoMudarEmOutra);
  }, []);

  const aVista = abas.find(a => a.numero === ativa)!;
  const { texto } = aVista.documento;
  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  const itensDoMenu: ItemDoMenu[] = [
    { nome: 'Abrir arquivo', atalho: 'Ctrl+O', icone: 'abrir', aoApertar: abrir },
    { nome: 'Salvar', atalho: 'Ctrl+S', icone: 'salvar', aoApertar: salvar },
    { nome: 'Salvar como', atalho: 'F12', icone: 'salvarComo', aoApertar: salvarComo },
    { nome: 'Localizar e substituir', atalho: 'Ctrl+F', icone: 'lupa', aoApertar: () => editores.current.get(ativa)?.localizar() },
    ...(instalado()
      ? ([
          { nome: 'Salvamento automático', icone: 'recuperar', aoApertar: () => setSalvamento(true) },
          { nome: 'Nova janela', atalho: 'Ctrl+N', icone: 'janela', aoApertar: () => novaJanela() },
          { nome: 'Tela cheia', atalho: 'F11', icone: 'telaCheia', aoApertar: telaCheia }
        ] satisfies ItemDoMenu[])
      : []),
    { nome: 'Manual de uso', icone: 'manual', aoApertar: () => abrirDoLeaf(lerDocumento(MANUAL, 'Manual do Leaf')) },
    { nome: 'Sobre o Leaf', icone: 'sobre', aoApertar: () => setSobre(true) }
  ];

  /** O que as cópias automáticas pedem à pessoa: o primeiro que valer. */
  const { copias } = documentos;
  const avisoDasCopias = [
    { vale: copias.falhou, aviso: 'O salvamento automático parou' },
    { vale: copias.situacao?.foraDoAr, aviso: 'A pasta das cópias sumiu' },
    { vale: copias.situacao?.ilegiveis, aviso: 'Há cópias de outra chave' },
    { vale: copias.situacao?.chaveSalva === false, aviso: 'Salve a chave das cópias automáticas' }
  ].find(a => a.vale)?.aviso;

  /** O atalho das abas só existe no Leaf instalado: no navegador, essas teclas são dele. */
  const seInstalado = (atalho: string) => (instalado() ? atalho : undefined);
  function itensDaAba({ numero, arquivo }: Aberto): ItemDoMenu[] {
    const caminho = arquivo?.caminho;
    const outras = abas.length > 1;
    return [
      { nome: 'Fechar', atalho: seInstalado('Ctrl+W'), aoApertar: () => fechar(numero) },
      ...(outras ? [{ nome: 'Fechar as outras', aoApertar: () => documentos.fecharOutras(numero) }] : []),
      ...(documentos.podeReabrir() ? [{ nome: 'Reabrir a última fechada', atalho: seInstalado('Ctrl+Shift+T'), aoApertar: documentos.reabrir }] : []),
      ...(outras && instalado() ? [{ nome: 'Levar para uma nova janela', aoApertar: () => documentos.levarParaNovaJanela(numero) }] : []),
      ...(caminho
        ? [
            { nome: 'Copiar o endereço', aoApertar: () => navigator.clipboard.writeText(caminho) },
            { nome: 'Mostrar na pasta', aoApertar: () => mostrarNaPasta(caminho) }
          ]
        : [])
    ];
  }

  return (
    <div className="app" data-largura={largura}>
      {/* No Leaf instalado, a faixa é também o alto da janela: arrastar o vão move a janela, e dois cliques a maximizam. */}
      <header className="topo" data-tauri-drag-region>
        {/* O instalado já mostra o ícone e o nome na barra de tarefas. */}
        {!instalado() && (
          <div className="marca">
            <span className="marca-desenho" aria-hidden="true">
              M<i>↓</i>
            </span>
            <span className="marca-nome">Leaf</span>
          </div>
        )}
        <Abas abas={abas} ativa={ativa} aoMostrar={mostrar} aoFechar={fechar} aoCriar={novo} aoMover={mover} itensDaAba={itensDaAba} />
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
        {instalado() && <BotoesDaJanela />}
      </header>
      <Endereco aberto={aVista} />

      {/* Todas ficam montadas, e só a ativa à vista: cada uma guarda o cursor, a rolagem e o que dá para desfazer.
          Na ordem em que abriram, e não na das abas: mudar um documento de lugar na página perderia a rolagem dele. */}
      {abas.toSorted((a, b) => a.numero - b.numero).map(({ numero, documento }) => (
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
        {avisoDasCopias && (
          <button type="button" className="aviso-das-copias" onClick={() => setSalvamento(true)}>
            {avisoDasCopias}
          </button>
        )}
        {versaoNova && <span className="versao-nova" role="status">Leaf {versaoNova} pronto: instala sozinho quando você fechar o programa</span>}
      </footer>
      {sobre && <SobreOLeaf aoFechar={() => setSobre(false)} />}
      {salvamento && <SalvamentoAutomatico copias={copias} aoRecuperar={documentos.recuperar} aoFechar={() => setSalvamento(false)} />}
      {pergunta && <JanelaDePergunta key={pergunta.numero} pergunta={pergunta} aoResponder={pergunta.responder} />}
    </div>
  );
}
