import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { version } from '../package.json';
import { guardado, guardar, VERSAO_VISTA } from './arquivos/preferencias';
import {
  aoBaixarVersaoNova, darNomeAJanela, estaJanela, instalado, mostrarNaPasta, novaJanela, outrasJanelas, pedirAba, telaCheia, type AbaArrastada
} from './arquivos/nativos';
import { nomeDaAba, useDocumentos, type Aberto } from './arquivos/useDocumentos';
import type { ApiDoEditor } from './editor/EditorAoVivo';
import { documentoNovo, lerDocumento } from './regras/arquivoMarkdown';
import { caminhoDaPasta } from './regras/pastas';
import { useSemper } from './semper/useSemper';
import { Abas, TIPO_DA_ABA } from './ui/Abas';
import { ArquivosRecentes } from './ui/ArquivosRecentes';
import { TEXTO_DE_BOAS_VINDAS, TITULO_DE_BOAS_VINDAS } from './ui/boasVindas';
import { BotoesDaJanela } from './ui/BotoesDaJanela';
import { DocumentoNaTela } from './ui/DocumentoNaTela';
import { Endereco } from './ui/Endereco';
import { EstadoNoSemper } from './ui/EstadoNoSemper';
import { EntrarNoSemper } from './ui/EntrarNoSemper';
import { JanelaDaPasta } from './ui/JanelaDaPasta';
import { JanelaDePergunta } from './ui/JanelaDePergunta';
import { JanelaDeRenomear } from './ui/JanelaDeRenomear';
import MANUAL from './ui/manual.md?raw';
import { Marca } from './ui/Marca';
import { MenuDoLeaf, type ItemDoMenu } from './ui/MenuDoLeaf';
import { PastasDoSemper } from './ui/PastasDoSemper';
import { SemperSemInternet } from './ui/SemperSemInternet';
import { SalvamentoAutomatico } from './ui/SalvamentoAutomatico';
import { SobreOLeaf } from './ui/SobreOLeaf';
import { Sumario } from './ui/Sumario';
import { useAtalhos } from './ui/useAtalhos';
import { usePreferencias } from './ui/usePreferencias';
import { CEM, useZoom } from './ui/useZoom';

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
  const semper = useSemper();
  const documentos = useDocumentos(versaoVista === version ? null : BOAS_VINDAS, () => void semper.atualizar(), () => void semper.relerDaqui());
  const { abas, ativa, pergunta, mudar, mostrar, mover, novo, abrir, abrirDoLeaf, salvar, salvarComo, fechar } = documentos;
  /** O editor de cada aba. */
  const editores = useRef(new Map<number, ApiDoEditor>());
  const escolherTudo = (comTitulo: boolean) => editores.current.get(ativa)?.escolherTudo(comTitulo);
  const { preferencias, escolher } = usePreferencias();
  const { largura, fonte, tamanho, espaco } = preferencias;
  const zoom = useZoom();
  const comSumario = preferencias.sumario === 'ligado';
  const mostrarSumario = () => escolher('sumario', comSumario ? 'desligado' : 'ligado');
  const [recentes, setRecentes] = useState(false);
  /** A aba cujo arquivo está mudando de nome. */
  const [renomeando, setRenomeando] = useState<number | null>(null);
  useAtalhos({ ...documentos, escolherTudo, zoom, mostrarSumario, mostrarRecentes: () => setRecentes(true), pedirNome: setRenomeando });

  const [entrando, setEntrando] = useState(false);
  /** A aba cuja anotação está mudando de pasta, no SEMPER. */
  const [mudandoDePasta, setMudandoDePasta] = useState<number | null>(null);
  const comConta = semper.entrada === 'dentro' || semper.entrada === 'semInternet';
  const comPastas = comConta && preferencias.pastas === 'ligado';
  const foraDoSemper = semper.entrada === 'fora';
  const { tirarDoSemper } = documentos;
  const aoSairDoSemper = useRef(tirarDoSemper);
  aoSairDoSemper.current = tirarDoSemper;
  // Vale também para a conta que saiu por outra janela, ou que o SEMPER encerrou.
  useEffect(() => {
    if (foraDoSemper) aoSairDoSemper.current();
  }, [foraDoSemper]);
  const [guardandoAqui, setGuardandoAqui] = useState(false);
  const ligada = semper.entrada === 'dentro' && !!semper.guarda?.aberta;
  const { enviarPendentes } = documentos;
  const aoLigar = useRef(enviarPendentes);
  aoLigar.current = enviarPendentes;
  useEffect(() => {
    if (ligada) void aoLigar.current();
  }, [ligada]);
  /** Fecha as abas do SEMPER, sobe o que falta e só então apaga o que está neste computador. */
  async function semPerder(acao: () => Promise<void>) {
    if (!(await documentos.fecharDoSemper())) return;
    if (await documentos.podeApagarDaqui()) await acao();
  }
  const sairDoSemper = () => semPerder(semper.sair);

  const [versaoNova, setVersaoNova] = useState<string | null>(null);
  useEffect(() => (instalado() ? aoBaixarVersaoNova(setVersaoNova) : undefined), []);
  const [sobre, setSobre] = useState(false);
  const [salvamento, setSalvamento] = useState(false);
  const aVista = abas.find(a => a.numero === ativa)!;
  const { texto } = aVista.documento;
  const renomeandoAba = abas.find(a => a.numero === renomeando);
  const mudandoAba = abas.find(a => a.numero === mudandoDePasta);
  const nomeDaJanela = nomeDaAba(aVista);
  useEffect(() => {
    if (instalado()) void darNomeAJanela(`${nomeDaJanela} - Leaf`);
  }, [nomeDaJanela]);
  /** Para onde dá para levar uma aba. Conferido quando se volta a esta janela, que é depois de as outras mudarem. */
  const [outras, setOutras] = useState<{ janela: string; nome: string }[]>([]);
  useEffect(() => {
    if (!instalado()) return;
    const conferir = () => void outrasJanelas().then(setOutras);
    conferir();
    window.addEventListener('focus', conferir);
    return () => window.removeEventListener('focus', conferir);
  }, []);
  /** Uma aba arrastada de outra janela pode ser solta em qualquer ponto desta. */
  const comAba = (acao: (evento: DragEvent) => void) => (evento: DragEvent) => {
    if (!instalado() || !evento.dataTransfer?.types.includes(TIPO_DA_ABA)) return;
    evento.preventDefault();
    acao(evento);
  };
  const soltarAba = comAba(evento => {
    const solta: AbaArrastada = JSON.parse(evento.dataTransfer.getData(TIPO_DA_ABA));
    if (solta.janela !== estaJanela()) void pedirAba(solta);
  });
  const palavras = useMemo(() => contarPalavras(texto), [texto]);
  const minutos = useMemo(() => minutosDeLeitura(palavras), [palavras]);

  const itensDoMenu: ItemDoMenu[] = [
    { nome: 'Abrir arquivo', atalho: 'Ctrl+O', icone: 'abrir', aoApertar: abrir },
    ...(instalado() ? [{ nome: 'Arquivos recentes', atalho: 'Ctrl+Shift+O', icone: 'recuperar' as const, aoApertar: () => setRecentes(true) }] : []),
    { nome: 'Salvar', atalho: 'Ctrl+S', icone: 'salvar', aoApertar: salvar },
    { nome: 'Salvar como', atalho: 'F12', icone: 'salvarComo', aoApertar: salvarComo },
    { nome: 'Imprimir', atalho: 'Ctrl+P', icone: 'imprimir', aoApertar: documentos.imprimir },
    ...(instalado() ? [{ nome: 'Exportar em PDF', icone: 'exportar' as const, aoApertar: () => documentos.exportar('pdf') }] : []),
    { nome: 'Exportar em HTML', icone: 'exportar', aoApertar: () => documentos.exportar('html') },
    { nome: 'Localizar e substituir', atalho: 'Ctrl+F', icone: 'lupa', aoApertar: () => editores.current.get(ativa)?.localizar() },
    { nome: comSumario ? 'Esconder o sumário' : 'Mostrar o sumário', atalho: 'Ctrl+Shift+E', icone: 'sumario', aoApertar: mostrarSumario },
    ...(instalado()
      ? ([
          { nome: 'Salvamento automático', icone: 'recuperar', aoApertar: () => setSalvamento(true) },
          { nome: 'Nova janela', atalho: 'Ctrl+N', icone: 'janela', aoApertar: () => novaJanela() },
          { nome: 'Tela cheia', atalho: 'F11', icone: 'telaCheia', aoApertar: telaCheia }
        ] satisfies ItemDoMenu[])
      : []),
    ...(instalado() && !comConta ? [{ nome: 'Entrar no SEMPER', icone: 'conta' as const, aoApertar: () => setEntrando(true) }] : []),
    ...(comConta
      ? ([
          { nome: comPastas ? 'Esconder as pastas do SEMPER' : 'Mostrar as pastas do SEMPER', icone: 'pastas', aoApertar: () => escolher('pastas', comPastas ? 'desligado' : 'ligado') },
          { nome: 'SEMPER sem internet', icone: 'salvar', aoApertar: () => setGuardandoAqui(true) },
          { nome: semper.email ? `Sair do SEMPER (${semper.email})` : 'Sair do SEMPER', icone: 'conta', aoApertar: () => void sairDoSemper() }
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
  function itensDaAba({ numero, arquivo, semper: anotacao }: Aberto): ItemDoMenu[] {
    const caminho = arquivo?.caminho;
    const haOutras = abas.length > 1;
    return [
      { nome: 'Fechar', atalho: seInstalado('Ctrl+W'), aoApertar: () => fechar(numero) },
      ...(haOutras ? [{ nome: 'Fechar as outras', aoApertar: () => documentos.fecharOutras(numero) }] : []),
      ...(documentos.podeReabrir() ? [{ nome: 'Reabrir a última fechada', atalho: seInstalado('Ctrl+Shift+T'), aoApertar: documentos.reabrir }] : []),
      ...(haOutras && instalado() ? [{ nome: 'Levar para uma nova janela', aoApertar: () => documentos.levarParaJanela(numero, null) }] : []),
      ...outras.map(({ janela, nome }) => ({ nome: `Levar para a janela "${nome.replace(/ - Leaf$/, '')}"`, aoApertar: () => documentos.levarParaJanela(numero, janela) })),
      ...(anotacao && comConta ? [{ nome: 'Mover para outra pasta', aoApertar: () => setMudandoDePasta(numero) }] : []),
      ...(caminho
        ? [
            { nome: 'Renomear', atalho: 'F2', aoApertar: () => setRenomeando(numero) },
            { nome: 'Mover para outra pasta', aoApertar: () => documentos.moverDePasta(numero) },
            { nome: 'Copiar o endereço', aoApertar: () => navigator.clipboard.writeText(caminho) },
            { nome: 'Mostrar na pasta', aoApertar: () => mostrarNaPasta(caminho) }
          ]
        : [])
    ];
  }

  return (
    <div className="app" data-largura={largura} data-fonte={fonte} data-tamanho={tamanho} data-espaco={espaco} onDragOver={comAba(() => {})} onDropCapture={soltarAba}>
      {/* No Leaf instalado, a faixa é também o alto da janela: arrastar o vão move a janela, e dois cliques a maximizam. */}
      <header className="topo" data-tauri-drag-region>
        {/* O instalado já mostra o ícone e o nome na barra de tarefas. */}
        {!instalado() && <Marca />}
        <Abas abas={abas} ativa={ativa} aoMostrar={mostrar} aoFechar={fechar} aoCriar={novo} aoMover={mover} itensDaAba={itensDaAba} />
        <MenuDoLeaf
          itens={itensDoMenu}
          preferencias={preferencias}
          aoEscolher={escolher}
        />
        {instalado() && <BotoesDaJanela />}
      </header>
      <Endereco aberto={aVista} pastasDoSemper={caminhoDaPasta(semper.pastas, aVista.semper?.pasta ?? null).map(p => p.nome)} />
      {comPastas && <PastasDoSemper semper={semper} aVista={aVista.semper} aoAbrir={id => void documentos.abrirAnotacao(id)} aoCriar={documentos.novaAnotacao} aoGuardarAqui={() => setGuardandoAqui(true)} />}
      {comSumario && <Sumario texto={texto} aoIr={lugar => editores.current.get(ativa)?.irPara(lugar)} />}

      {/* Todas ficam montadas, e só a ativa à vista: cada uma guarda o cursor, a rolagem e o que dá para desfazer.
          Na ordem em que abriram, e não na das abas: mudar um documento de lugar na página perderia a rolagem dele. */}
      {abas.toSorted((a, b) => a.numero - b.numero).map(({ numero, documento }) => (
        <DocumentoNaTela
          key={numero}
          titulo={documento.titulo}
          texto={documento.texto}
          aVista={numero === ativa}
          corretor={preferencias.corretor === 'ligado'}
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
        <EstadoNoSemper aberto={aVista} estado={documentos.noSemper[ativa]} />
        {aVista.antigo && <span title="O arquivo usa um formato antigo de texto. O que está escrito não muda.">Formato antigo: ao salvar, passa para UTF-8</span>}
        {zoom.zoom !== CEM && instalado() && (
          <button type="button" className="botao-do-pe" title="Voltar ao tamanho normal (Ctrl+0)" onClick={zoom.normal}>
            Zoom de {zoom.zoom}%
          </button>
        )}
        {avisoDasCopias && (
          <button type="button" className="aviso-das-copias" onClick={() => setSalvamento(true)}>
            {avisoDasCopias}
          </button>
        )}
        {versaoNova && <span className="versao-nova" role="status">Leaf {versaoNova} pronto: instala sozinho quando você fechar o programa</span>}
      </footer>
      {recentes && <ArquivosRecentes aoAbrir={documentos.abrirCaminho} aoFechar={() => setRecentes(false)} />}
      {renomeandoAba?.arquivo?.caminho && (
        <JanelaDeRenomear
          nome={renomeandoAba.arquivo.name}
          aoRenomear={nome => documentos.renomear(renomeandoAba.numero, nome)}
          aoFechar={() => setRenomeando(null)}
        />
      )}
      {entrando && <EntrarNoSemper semper={semper} aoFechar={() => setEntrando(false)} aoEntrar={() => setGuardandoAqui(true)} />}
      {guardandoAqui && !entrando && comConta && <SemperSemInternet semper={semper} aoParar={() => semPerder(semper.pararDeGuardar)} aoFechar={() => setGuardandoAqui(false)} />}
      {mudandoAba?.semper && (
        <JanelaDaPasta
          pastas={semper.pastas}
          atual={mudandoAba.semper.pasta}
          aoMudar={pasta => documentos.mudarPastaDaAnotacao(mudandoAba.numero, pasta)}
          aoFechar={() => setMudandoDePasta(null)}
        />
      )}
      {sobre && <SobreOLeaf aoFechar={() => setSobre(false)} />}
      {salvamento && <SalvamentoAutomatico copias={copias} aoRecuperar={documentos.recuperar} aoFechar={() => setSalvamento(false)} />}
      {pergunta && <JanelaDePergunta key={pergunta.numero} pergunta={pergunta} aoResponder={pergunta.responder} />}
    </div>
  );
}
