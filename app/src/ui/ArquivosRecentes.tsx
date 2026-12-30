// A janela dos últimos arquivos abertos, do mais novo para o mais antigo. Só no Leaf instalado: o navegador não os reabre sozinho.
import { useEffect, useRef, useState } from 'react';
import { arquivosRecentes, esquecerRecentes, partesDoCaminho } from '../arquivos/nativos';

export function ArquivosRecentes({ aoAbrir, aoFechar }: { aoAbrir: (caminho: string) => void; aoFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [recentes, setRecentes] = useState<string[] | null>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
    void arquivosRecentes().then(setRecentes, () => setRecentes([]));
  }, []);

  return (
    <dialog ref={janela} className="janela" aria-labelledby="recentes-titulo" onClose={aoFechar}>
      <h2 id="recentes-titulo">Arquivos recentes</h2>
      {recentes?.length === 0 && <p>Os arquivos que você abrir ou salvar aparecem aqui.</p>}
      <ul className="recentes">
        {recentes?.map(caminho => {
          const { pasta, nome } = partesDoCaminho(caminho);
          return (
            <li key={caminho}>
              <button
                type="button"
                title={caminho}
                onClick={() => {
                  aoAbrir(caminho);
                  janela.current?.close();
                }}
              >
                <strong>{nome}</strong>
                <span>{pasta}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="janela-acoes">
        {!!recentes?.length && (
          <button type="button" className="janela-botao" onClick={() => void esquecerRecentes().then(() => setRecentes([]))}>
            Limpar a lista
          </button>
        )}
        <button type="button" className="janela-botao principal" onClick={() => janela.current?.close()}>
          Fechar
        </button>
      </div>
    </dialog>
  );
}
