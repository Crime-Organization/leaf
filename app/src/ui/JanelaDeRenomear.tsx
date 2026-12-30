// A janela que troca o nome do arquivo de uma aba. O problema com o nome aparece nela, e o que se digitou não se perde.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { partesDoNome } from '../regras/arquivoMarkdown';

interface Props {
  nome: string;
  /** Troca o nome. Devolve o que deu errado, ou null se deu certo. */
  aoRenomear: (nome: string) => Promise<string | null>;
  aoFechar: () => void;
}

export function JanelaDeRenomear({ nome, aoRenomear, aoFechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const { base, extensao } = partesDoNome(nome);
  const [novo, setNovo] = useState(base);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
    campo.current?.select();
  }, []);

  async function renomear(evento: FormEvent) {
    evento.preventDefault();
    const problema = await aoRenomear(novo.trim() + extensao);
    setErro(problema);
    if (problema === null) janela.current?.close();
  }

  return (
    <dialog ref={janela} className="janela" aria-labelledby="renomear-titulo" onClose={aoFechar}>
      <h2 id="renomear-titulo">Renomear o arquivo</h2>
      <form onSubmit={renomear}>
        <div className="campo-do-nome">
          <input
            ref={campo}
            aria-label="Nome do arquivo"
            aria-invalid={erro !== null}
            aria-describedby="renomear-erro"
            value={novo}
            spellCheck={false}
            onChange={e => setNovo(e.target.value)}
          />
          <span>{extensao}</span>
        </div>
        <p id="renomear-erro" className="erro-do-campo" role="alert">{erro}</p>
        <div className="janela-acoes">
          <button type="button" className="janela-botao" onClick={() => janela.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="janela-botao principal">
            Renomear
          </button>
        </div>
      </form>
    </dialog>
  );
}
