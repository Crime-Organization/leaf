// A janela do salvamento automático: onde ficam as cópias, a chave que as abre e o que dá para recuperar.
import { useEffect, useRef, useState } from 'react';
import { mudarPasta, salvarChave, usarChave } from '../arquivos/copias';
import type { Copias } from '../arquivos/useCopias';
import { nomeDaAba } from '../arquivos/useDocumentos';
import { DIAS_PARA_RECUPERAR, type Copia } from '../regras/copias';

interface Props {
  copias: Copias;
  aoRecuperar: (copia: Copia) => void;
  aoFechar: () => void;
}

/** O que dizer dos erros que a pessoa pode resolver. Os outros vão para a mensagem geral. */
const MOTIVO: Record<string, string> = {
  'na-pasta-das-copias': 'Escolha outro lugar: na mesma pasta das cópias, quem as pegasse levaria a chave junto.',
  'sem-chave': 'Esse arquivo não tem uma chave do Leaf. Escolha o arquivo que você salvou em "Salvar a chave".'
};
const FALHA = 'Não deu certo. Confira se a pasta existe e se você pode gravar nela.';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function SalvamentoAutomatico({ copias, aoRecuperar, aoFechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const [lista, setLista] = useState<Copia[] | null>(null);
  const [recado, setRecado] = useState('');
  const [ocupada, setOcupada] = useState(false);
  const { situacao, falhou } = copias;

  async function fazer(acao: () => Promise<string | null>) {
    setOcupada(true);
    setRecado('');
    try {
      const dito = await acao();
      if (dito) setRecado(dito);
      setLista(await copias.listar());
    } catch (erro) {
      setRecado(MOTIVO[String(erro)] ?? FALHA);
    } finally {
      setOcupada(false);
    }
  }
  const relendo = async (escolheu: boolean, dito: string) => {
    if (!escolheu) return null;
    await copias.relerTudo();
    return dito;
  };

  const abrir = useRef(fazer);
  useEffect(() => {
    if (!janela.current?.open) janela.current?.showModal();
    void abrir.current(async () => null);
  }, []);

  const botao = (nome: string, acao: () => Promise<string | null>) => (
    <button type="button" className="janela-botao" disabled={ocupada} onClick={() => void fazer(acao)}>
      {nome}
    </button>
  );

  return (
    <dialog ref={janela} className="janela janela-larga" aria-labelledby="salvamento-titulo" onClose={aoFechar}>
      <h2 id="salvamento-titulo">Salvamento automático</h2>
      <p>
        O Leaf guarda sozinho o que você ainda não salvou, com criptografia, e abre tudo de novo na próxima vez. O seu arquivo só muda quando você salva.
      </p>
      {falhou && <p className="janela-motivo">As cópias não estão sendo guardadas agora. Salve os seus documentos com Ctrl+S.</p>}

      {situacao && (
        <>
          <h3>Pasta das cópias</h3>
          <p className="caminho">{situacao.pasta}</p>
          {situacao.foraDoAr && <p className="janela-motivo">Esta pasta não foi encontrada. As cópias ficam neste computador até ela voltar.</p>}
          <div className="janela-botoes">
            {botao('Escolher outra pasta', async () => {
              await copias.guardarTudo();
              return relendo(await mudarPasta(), 'Pronto: as cópias agora ficam na pasta nova.');
            })}
          </div>

          <h3>Chave</h3>
          <p>
            Só a chave abre as cópias. Ela está guardada neste computador. Salve-a também em outro lugar, fora da pasta das cópias:{' '}
            <strong>sem a chave e sem este computador, ninguém recupera os textos.</strong>
          </p>
          {!situacao.chaveSalva && <p className="janela-motivo">Você ainda não salvou a chave.</p>}
          {situacao.ilegiveis > 0 && (
            <p className="janela-motivo">
              {situacao.ilegiveis === 1 ? 'Uma cópia da pasta foi feita' : `${situacao.ilegiveis} cópias da pasta foram feitas`} com outra chave. Para abrir, use a chave do outro computador.
            </p>
          )}
          <div className="janela-botoes">
            {botao('Salvar a chave', async () => ((await salvarChave()) ? 'Chave salva. Guarde bem esse arquivo.' : null))}
            {botao('Usar uma chave salva', async () => relendo(await usarChave(), 'Pronto: este computador agora usa essa chave.'))}
          </div>
        </>
      )}

      <h3>Recuperar</h3>
      <p>O que você fechou sem salvar, e o que já foi salvo, fica aqui por {DIAS_PARA_RECUPERAR} dias.</p>
      {lista?.length === 0 && <p>Nada para recuperar.</p>}
      {!!lista?.length && (
        <ul className="recuperar" aria-label="Para recuperar">
          {lista.map(copia => (
            <li key={copia.id}>
              <span>
                {nomeDaAba(copia.aba)} <small>{quando(copia.quando)}</small>
              </span>
              <button
                type="button"
                className="janela-botao"
                aria-label={`Abrir ${nomeDaAba(copia.aba)}`}
                onClick={() => {
                  aoRecuperar(copia);
                  janela.current?.close();
                }}
              >
                Abrir
              </button>
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="janela-recado">{recado}</p>
      <div className="janela-acoes">
        {botao('Baixar tudo em .md', async () => ((await copias.baixar()) ? 'Pronto: os textos foram baixados, sem criptografia.' : null))}
        <button type="button" className="janela-botao principal" onClick={() => janela.current?.close()}>
          Fechar
        </button>
      </div>
    </dialog>
  );
}
