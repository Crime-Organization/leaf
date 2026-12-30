// O PIN que abre, sem internet, os documentos do SEMPER guardados neste computador.
import { useState } from 'react';
import type { Semper } from '../semper/useSemper';

const LETRAS_DO_PIN = 4;

interface PropsDoCampo {
  nome: string;
  valor: string;
  aoMudar: (pin: string) => void;
  disabled?: boolean;
}
export function CampoDoPin({ nome, valor, aoMudar, disabled }: PropsDoCampo) {
  return (
    <label>
      {nome}
      <input
        className="campo-do-pin" type="password" inputMode="numeric" autoComplete="off" required
        pattern={`\\d{${LETRAS_DO_PIN}}`} maxLength={LETRAS_DO_PIN} title="Quatro números"
        value={valor} disabled={disabled} onChange={e => aoMudar(e.target.value.replace(/\D/g, ''))}
      />
    </label>
  );
}

export function PinDoSemper({ semper: { guarda, desbloquear } }: { semper: Semper }) {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!guarda) return null;
  if (guarda.vencida) return <p role="alert">Faz mais de 15 dias que este computador não se conecta ao SEMPER. Conecte à internet uma vez para abrir os documentos.</p>;
  if (!guarda.restantes) return <p role="alert">O PIN foi errado cinco vezes. Conecte à internet para abrir os documentos.</p>;

  /** Com o quarto número, já confere. */
  async function digitar(novo: string) {
    setPin(novo);
    if (novo.length < LETRAS_DO_PIN) return;
    setOcupado(true);
    setErro('');
    try {
      setErro((await desbloquear(novo)) ? '' : 'PIN incorreto.');
    } catch {
      setErro('Não deu para abrir a pasta deste computador. Tente de novo.');
    }
    setPin('');
    setOcupado(false);
  }

  return (
    <div className="pin">
      <p>Sem internet. Digite o PIN para abrir os documentos deste computador.</p>
      <CampoDoPin nome="PIN" valor={pin} aoMudar={novo => void digitar(novo)} disabled={ocupado} />
      <p role="status">{ocupado && 'Abrindo…'}</p>
      <p className="erro-do-campo" role="alert">{erro && `${erro} ${guarda.restantes === 1 ? 'Resta 1 tentativa.' : `Restam ${guarda.restantes} tentativas.`}`}</p>
    </div>
  );
}
