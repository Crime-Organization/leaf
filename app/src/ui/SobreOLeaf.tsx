// A janela "Sobre o Leaf": a versão, o autor, a licença e onde está o código.
import { useEffect, useRef } from 'react';
import { version } from '../../package.json';
import { Marca } from './Marca';

const CODIGO = 'https://github.com/Crime-Organization/leaf';

export function SobreOLeaf({ aoFechar }: { aoFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
  }, []);

  return (
    <dialog ref={janela} className="janela" aria-labelledby="sobre-o-leaf-titulo" onClose={aoFechar}>
      <h2 id="sobre-o-leaf-titulo">Sobre o Leaf</h2>
      <Marca />
      <dl className="sobre">
        <dt>Versão</dt>
        <dd>{version}</dd>
        <dt>Autor</dt>
        <dd>Mateus Freitas Gonçalves</dd>
        <dt>Licença</dt>
        <dd>
          <a href={`${CODIGO}/blob/main/LICENSE`} target="_blank" rel="noreferrer">AGPL-3.0</a>, software livre e sem garantia
        </dd>
        <dt>Código</dt>
        <dd>
          <a href={CODIGO} target="_blank" rel="noreferrer">github.com/Crime-Organization/leaf</a>
        </dd>
      </dl>
      <div className="janela-acoes">
        <button type="button" className="janela-botao principal" onClick={() => janela.current?.close()}>
          Fechar
        </button>
      </div>
    </dialog>
  );
}
