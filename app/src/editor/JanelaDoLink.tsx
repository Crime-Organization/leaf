// A janela que pede o endereço do link. É o <dialog> do navegador: o foco preso nela e o Esc já vêm prontos.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TAMANHO_DO_ENDERECO } from '../regras/formatacao';

const ENDERECO_INICIAL = 'https://';
/** O "https://" que já estava no campo, quando a pessoa cola depois dele um endereço completo. */
const COMECO_DOBRADO = /^https:\/\/(?=(https?:\/\/|mailto:))/i;

interface Props {
  /** Tenta pôr o link. Devolve o motivo quando o endereço ou o trecho não serve, e a janela continua aberta. */
  aoConfirmar: (endereco: string) => string | null;
  /** A janela fechou, com ou sem link. */
  aoFechar: () => void;
}

export function JanelaDoLink({ aoConfirmar, aoFechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const [endereco, setEndereco] = useState(ENDERECO_INICIAL);
  const [motivo, setMotivo] = useState<string | null>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
  }, []);

  function confirmar(evento: FormEvent) {
    evento.preventDefault();
    const recusa = aoConfirmar(endereco.trim().replace(COMECO_DOBRADO, ''));
    setMotivo(recusa);
    if (!recusa) janela.current?.close();
  }

  return (
    <dialog ref={janela} className="janela" aria-labelledby="janela-do-link-titulo" onClose={aoFechar}>
      <form onSubmit={confirmar} noValidate>
        <h2 id="janela-do-link-titulo">Pôr link</h2>
        <label htmlFor="janela-do-link-endereco">Endereço do link</label>
        <input
          id="janela-do-link-endereco"
          className="campo"
          type="url"
          value={endereco}
          onChange={evento => setEndereco(evento.target.value)}
          maxLength={TAMANHO_DO_ENDERECO}
          autoComplete="off"
          aria-invalid={motivo !== null}
          aria-describedby={motivo ? 'janela-do-link-motivo' : undefined}
        />
        {motivo && (
          <p id="janela-do-link-motivo" className="janela-motivo" role="alert">
            {motivo}
          </p>
        )}
        <div className="janela-acoes">
          <button type="button" className="janela-botao" onClick={() => janela.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="janela-botao principal">
            Pôr link
          </button>
        </div>
      </form>
    </dialog>
  );
}
