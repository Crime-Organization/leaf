// A janela que conta um problema ou pede uma escolha. Fechar com o Esc é o mesmo que cancelar.
import { useEffect, useRef } from 'react';

export interface Pergunta {
  titulo: string;
  texto: string;
  /** Os botões, além do de cancelar. O último é o principal. */
  opcoes: string[];
  /** O nome do botão que só fecha a janela. */
  cancelar: string;
}

interface Props {
  pergunta: Pergunta;
  /** A opção escolhida, ou null se a pessoa cancelou. */
  aoResponder: (opcao: string | null) => void;
}

export function JanelaDePergunta({ pergunta, aoResponder }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const escolha = useRef<string | null>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
  }, []);

  function responder(opcao: string | null) {
    escolha.current = opcao;
    janela.current?.close();
  }

  return (
    <dialog
      ref={janela}
      className="janela"
      aria-labelledby="janela-de-pergunta-titulo"
      aria-describedby="janela-de-pergunta-texto"
      onClose={() => aoResponder(escolha.current)}
    >
      <h2 id="janela-de-pergunta-titulo">{pergunta.titulo}</h2>
      <p id="janela-de-pergunta-texto">{pergunta.texto}</p>
      <div className="janela-acoes">
        <button type="button" className="janela-botao" onClick={() => responder(null)}>
          {pergunta.cancelar}
        </button>
        {pergunta.opcoes.map((opcao, i) => (
          <button
            key={opcao}
            type="button"
            className={i === pergunta.opcoes.length - 1 ? 'janela-botao principal' : 'janela-botao'}
            onClick={() => responder(opcao)}
          >
            {opcao}
          </button>
        ))}
      </div>
    </dialog>
  );
}
