// A janela de entrar na conta do SEMPER: o e-mail e a senha e, para quem usa as duas etapas, o código. A senha só vai para o SEMPER.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { confirmarCodigo, entrar } from '../semper/banco';
import type { Semper } from '../semper/useSemper';

/** `aoEntrar`: a conta entrou, e este computador ainda não guarda os documentos dela. */
export function EntrarNoSemper({ semper, aoEntrar, aoFechar }: { semper: Semper; aoEntrar: () => void; aoFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);
  const pedeCodigo = semper.entrada === 'codigo';
  const dentro = semper.entrada === 'dentro';
  const semPasta = !semper.guarda || semper.guarda.deOutra;
  const convidar = useRef(aoEntrar);
  convidar.current = aoEntrar;

  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
  }, []);
  useEffect(() => {
    if (!dentro) return;
    if (semPasta) convidar.current();
    janela.current?.close();
  }, [dentro, semPasta]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = new FormData(evento.currentTarget);
    const campo = (nome: string) => String(campos.get(nome));
    setOcupada(true);
    setErro(null);
    try {
      await (pedeCodigo ? confirmarCodigo(campo('codigo')) : entrar(campo('email'), campo('senha')));
      await semper.atualizar();
    } catch (recusa) {
      setErro((recusa as Error).message);
    } finally {
      setOcupada(false);
    }
  }

  return (
    <dialog ref={janela} className="janela" aria-labelledby="entrar-titulo" onClose={aoFechar}>
      <h2 id="entrar-titulo">Entrar no SEMPER</h2>
      <form onSubmit={enviar}>
        {pedeCodigo ? (
          <label key="codigo">
            Código do aplicativo autenticador
            <input className="campo" name="codigo" inputMode="numeric" autoComplete="one-time-code" autoFocus required />
          </label>
        ) : (
          <div key="senha" className="entrar-campos">
            <p>Use o mesmo e-mail e a mesma senha do site. O Leaf não guarda a sua senha.</p>
            <label>
              E-mail
              <input className="campo" name="email" type="email" autoComplete="username" autoFocus required />
            </label>
            <label>
              Senha
              <input className="campo" name="senha" type="password" autoComplete="off" required />
            </label>
          </div>
        )}
        <p className="erro-do-campo" role="alert">{erro}</p>
        <div className="janela-acoes">
          <button type="button" className="janela-botao" onClick={() => janela.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="janela-botao principal" disabled={ocupada}>
            {pedeCodigo ? 'Confirmar' : 'Entrar'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
