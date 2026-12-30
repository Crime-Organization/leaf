// A janela de guardar os documentos do SEMPER neste computador: a pasta e o PIN que os abre sem internet.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { escolherPasta, pastaSugerida, recadoDaRecusa, trocarPin } from '../semper/guardadas';
import type { Semper } from '../semper/useSemper';
import { CampoDoPin } from './PinDoSemper';

interface Props {
  semper: Semper;
  /** Apaga o que está neste computador, depois de subir o que falta. */
  aoParar: () => Promise<void>;
  aoFechar: () => void;
}

const dia = (segundos: number) => new Date(segundos * 1000).toLocaleDateString('pt-BR');

export function SemperSemInternet({ semper, aoParar, aoFechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const [pasta, setPasta] = useState('');
  const [pin, setPin] = useState('');
  const [deNovo, setDeNovo] = useState('');
  const [erro, setErro] = useState('');
  const [recado, setRecado] = useState('');
  const [ocupada, setOcupada] = useState(false);
  const { guarda, entrada, email } = semper;
  const comInternet = entrada === 'dentro';

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
    void pastaSugerida().then(setPasta);
  }, []);

  async function fazer(acao: () => Promise<unknown>, dito = '') {
    setOcupada(true);
    setErro('');
    setRecado('');
    try {
      await acao();
      setPin('');
      setDeNovo('');
      setRecado(dito);
    } catch (recusa) {
      setErro(recadoDaRecusa(recusa));
    } finally {
      setOcupada(false);
    }
  }
  const comPin = (acao: () => Promise<unknown>, dito: string) => (evento: FormEvent) => {
    evento.preventDefault();
    if (pin === deNovo) void fazer(acao, dito);
    else setErro('Os dois PINs não são iguais.');
  };
  const parar = () => {
    janela.current?.close();   // pode haver perguntas sobre o que ainda não subiu
    void aoParar();
  };
  const campos = (
    <div className="campos-do-pin">
      <CampoDoPin nome="PIN de quatro números" valor={pin} aoMudar={setPin} />
      <CampoDoPin nome="Repita o PIN" valor={deNovo} aoMudar={setDeNovo} />
    </div>
  );
  const pe = (principal?: string) => (
    <>
      <p className="erro-do-campo" role="alert">{erro}</p>
      <p role="status" className="janela-recado">{recado}</p>
      <div className="janela-acoes">
        <button type="button" className="janela-botao" onClick={() => janela.current?.close()}>{principal ? 'Agora não' : 'Fechar'}</button>
        {principal && <button type="submit" className="janela-botao principal" disabled={ocupada}>{principal}</button>}
      </div>
    </>
  );

  return (
    <dialog ref={janela} className="janela janela-larga" aria-labelledby="sem-internet-titulo" onClose={aoFechar}>
      <h2 id="sem-internet-titulo">SEMPER sem internet</h2>
      {!guarda && comInternet && (
        <form onSubmit={comPin(() => semper.comecar(pasta, pin), 'Pronto. Os documentos estão sendo guardados neste computador.')}>
          <p>O Leaf pode guardar neste computador todos os documentos que você vê no SEMPER, com criptografia. Sem internet, você os abre com um PIN, e o que escrever sobe quando a conexão voltar.</p>
          <h3>Pasta</h3>
          <p className="caminho">{pasta}</p>
          <div className="janela-botoes">
            <button type="button" className="janela-botao" onClick={() => void fazer(async () => setPasta((await escolherPasta()) ?? pasta))}>Escolher outra pasta</button>
          </div>
          <h3>PIN</h3>
          <p>Só serve neste computador e só quando não há internet. Depois de 15 dias sem conexão, ou de cinco erros, é preciso conectar.</p>
          {campos}
          {pe('Guardar neste computador')}
        </form>
      )}
      {!guarda && !comInternet && (
        <>
          <p>Conecte à internet para guardar os documentos neste computador.</p>
          {pe()}
        </>
      )}
      {guarda?.deOutra && (
        <>
          <p>Este computador guarda os documentos de outra conta ({guarda.email}). Para guardar os de {email}, apague antes os que estão aqui. No SEMPER, nada muda, mas o que a outra conta escreveu e ainda não subiu se perde.</p>
          <div className="janela-botoes">
            <button type="button" className="janela-botao" disabled={ocupada} onClick={() => void fazer(semper.pararDeGuardar)}>Apagar os da outra conta</button>
          </div>
          {pe()}
        </>
      )}
      {guarda && !guarda.deOutra && (
        <>
          <h3>Pasta</h3>
          <p className="caminho">{guarda.pasta}</p>
          <p>Os arquivos só abrem no Leaf, neste computador. Sem conectar, abrem até {dia(guarda.ate)}.</p>
          <h3>Trocar o PIN</h3>
          {comInternet ? (
            <form onSubmit={comPin(() => trocarPin(pin), 'PIN trocado.')}>
              {campos}
              <div className="janela-botoes">
                <button type="submit" className="janela-botao" disabled={ocupada}>Trocar o PIN</button>
              </div>
            </form>
          ) : <p>Conecte à internet para trocar o PIN.</p>}
          <h3>Parar de guardar</h3>
          <p>Apaga os documentos deste computador. No SEMPER, nada muda.</p>
          <div className="janela-botoes">
            <button type="button" className="janela-botao" onClick={parar}>Apagar deste computador</button>
          </div>
          {pe()}
        </>
      )}
    </dialog>
  );
}
