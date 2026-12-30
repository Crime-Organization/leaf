// O zoom da tela inteira no Leaf instalado. No navegador, o zoom é o dele.
import { useEffect, useRef, useState } from 'react';
import { darZoom, instalado } from '../arquivos/nativos';
import { guardado, guardar, ZOOM } from '../arquivos/preferencias';

/** Os degraus, em porcentagem: os mesmos do Chrome, até onde ainda cabe texto na janela. */
export const DEGRAUS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300];
export const CEM = 100;
/** Quanto a roda gira num estalo. O gesto de pinça no touchpad manda muitos giros pequenos, que se somam. */
const GIRO_DE_UM_DEGRAU = 100;

const lido = () => {
  const zoom = Number(guardado(ZOOM));
  return DEGRAUS.includes(zoom) ? zoom : CEM;
};

export function useZoom() {
  const [zoom, setZoom] = useState(lido);
  const mudar = (novo: number) => {
    setZoom(novo);
    guardar(ZOOM, String(novo));
  };
  /** Um degrau para cima (1) ou para baixo (-1). */
  const andar = (passo: number) => mudar(DEGRAUS[Math.min(DEGRAUS.length - 1, Math.max(0, DEGRAUS.indexOf(zoom) + passo))]);
  const atual = useRef(andar);
  atual.current = andar;

  useEffect(() => {
    if (instalado()) void darZoom(zoom / CEM);
  }, [zoom]);

  useEffect(() => {
    if (!instalado()) return;
    let giro = 0;
    const aoGirar = (evento: WheelEvent) => {
      if (!evento.ctrlKey) return;
      evento.preventDefault();
      giro += evento.deltaY;
      if (Math.abs(giro) < GIRO_DE_UM_DEGRAU) return;
      atual.current(giro < 0 ? 1 : -1);
      giro = 0;
    };
    const aoMudarEmOutra = () => setZoom(lido());
    window.addEventListener('wheel', aoGirar, { passive: false });
    window.addEventListener('storage', aoMudarEmOutra);
    return () => {
      window.removeEventListener('wheel', aoGirar);
      window.removeEventListener('storage', aoMudarEmOutra);
    };
  }, []);

  return { zoom, aumentar: () => andar(1), diminuir: () => andar(-1), normal: () => mudar(CEM) };
}
