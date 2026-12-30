// A janela que muda uma anotação do SEMPER de pasta.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { caminhosEscritos, type Pasta } from '../regras/pastas';

interface Props {
  pastas: Pasta[];
  atual: string | null;
  /** Muda a pasta. Devolve o que deu errado, ou null se deu certo. */
  aoMudar: (pasta: string | null) => Promise<string | null>;
  aoFechar: () => void;
}

export function JanelaDaPasta({ pastas, atual, aoMudar, aoFechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const [escolhida, setEscolhida] = useState(atual ?? '');
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
  }, []);

  async function mudar(evento: FormEvent) {
    evento.preventDefault();
    const problema = await aoMudar(escolhida || null);
    setErro(problema);
    if (problema === null) janela.current?.close();
  }

  return (
    <dialog ref={janela} className="janela" aria-labelledby="pasta-titulo" onClose={aoFechar}>
      <h2 id="pasta-titulo">Mover para outra pasta</h2>
      <form onSubmit={mudar}>
        <label>
          Pasta do SEMPER
          <select className="campo" value={escolhida} onChange={e => setEscolhida(e.target.value)}>
            <option value="">Fora das pastas</option>
            {caminhosEscritos(pastas).map(({ id, caminho }) => <option key={id} value={id}>{caminho}</option>)}
          </select>
        </label>
        <p className="erro-do-campo" role="alert">{erro}</p>
        <div className="janela-acoes">
          <button type="button" className="janela-botao" onClick={() => janela.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="janela-botao principal">
            Mover
          </button>
        </div>
      </form>
    </dialog>
  );
}
