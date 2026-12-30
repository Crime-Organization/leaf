// Os desenhos dos botões da barra de formatação. Traço único, na cor do texto, no tamanho do SEMPER (15px).
import type { ReactNode } from 'react';
import type { NomeDoIcone } from './formatar';

/** O tamanho dos ícones da barra, o mesmo do SEMPER. */
const TAMANHO = 15;

const DESENHOS: Record<NomeDoIcone, ReactNode> = {
  // Cabeçalho: um "H" de título.
  texto: <path d="M4 3v10M12 3v10M4 8h8" />,
  // Sumário: os títulos, com o recuo de cada um.
  sumario: <path d="M2.500 4h9M5 8h8.500M5 12h6" />,
  // As pastas do SEMPER: a barra ao lado do texto.
  pastas: <path d="M2.500 3h11v10h-11zM6.500 3v10M3.800 5.500h1.400M3.800 8h1.400" />,
  // A conta: a pessoa.
  conta: <path d="M8 8.200a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400zM3 13.500c.500-2.300 2.500-3.500 5-3.500s4.500 1.200 5 3.500" />,
  atualizar: <path d="M13 8a5 5 0 1 1-1.500-3.500M13 2.500v3h-3" />,
  imprimir: <path d="M4.500 6V2.500h7V6M4.500 11.500h-2V6h11v5.500h-2M4.500 9.500h7v4h-7z" />,
  // Uma folha com a seta que sai dela.
  exportar: <path d="M9 2.500H3.500v11h9V9M8 8l5.500-5.500M10 2.500h3.500V6" />,
  // Lista com marcadores.
  lista: (
    <>
      <circle cx="3.2" cy="4" r="1" fill="currentColor" stroke="none" />
      <circle cx="3.2" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="3.2" cy="12" r="1" fill="currentColor" stroke="none" />
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
    </>
  ),
  // Lista numerada.
  numerada: (
    <>
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
      <text x="1.4" y="5.6" fontSize="5" fill="currentColor" stroke="none">
        1
      </text>
      <text x="1.4" y="9.6" fontSize="5" fill="currentColor" stroke="none">
        2
      </text>
      <text x="1.4" y="13.6" fontSize="5" fill="currentColor" stroke="none">
        3
      </text>
    </>
  ),
  // Lista de tarefas: a caixinha marcada.
  caixinha: (
    <>
      <rect x="2.4" y="2.4" width="11.2" height="11.2" rx="2.6" />
      <path d="M5 8.2l2 2 4-4.5" />
    </>
  ),
  // Citação.
  citacao: (
    <path d="M6 4.6C4.2 5.6 3.2 7 3.2 8.8c0 1.3.8 2.2 1.9 2.2 1 0 1.8-.8 1.8-1.8s-.7-1.7-1.6-1.7h-.3c.2-.9.9-1.6 1.8-2.1zM12.4 4.6c-1.8 1-2.8 2.4-2.8 4.2 0 1.3.8 2.2 1.9 2.2 1 0 1.8-.8 1.8-1.8s-.7-1.7-1.6-1.7h-.3c.2-.9.9-1.6 1.8-2.1z" />
  ),
  // Código.
  codigo: <path d="M6 5L3 8l3 3M10 5l3 3-3 3" />,
  // Documento novo.
  novo: <path d="M8 3v10M3 8h10" />,
  // Abrir: a pasta.
  abrir: <path d="M2 12.5v-9h4l1.5 2H14v7z" />,
  // Salvar: a seta que desce para a bandeja.
  salvar: <path d="M8 2.5v7M5 7l3 3 3-3M2.5 10.5v3h11v-3" />,
  // Salvar como: a mesma seta, com um "+" ao lado.
  salvarComo: <path d="M6 2.5v7M3.5 7L6 9.5 8.5 7M2 10.5v3h12v-3M12 3v4M10 5h4" />,
  // O manual: o livro aberto.
  manual: <path d="M8 4.5C6.5 3.5 4.5 3 2 3v9c2.5 0 4.5.5 6 1.5 1.5-1 3.5-1.5 6-1.5V3c-2.5 0-4.5.5-6 1.5zM8 4.5v9" />,
  // Sobre o Leaf: o "i" no círculo.
  sobre: <path d="M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2zM8 7.5v3.5M8 5v.2" />,
  // Salvamento automático: o relógio que volta.
  recuperar: <path d="M2.5 3v3.5H6M2.8 6.2A5.7 5.7 0 1 1 2.5 9M8 5v3.2l2.2 1.3" />,
  // Nova janela: uma atrás da outra.
  janela: <path d="M5.5 5.5V2.5h8v8h-3M2.5 5.5h8v8h-8z" />,
  // Tela cheia: os quatro cantos.
  telaCheia: <path d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />,
  // Os botões da janela: o traço, o quadrado e os dois quadrados.
  minimizar: <path d="M3 8h10" />,
  maximizar: <path d="M3.5 3.5h9v9h-9z" />,
  restaurar: <path d="M6 5.5V3h7v7h-2.5M3 6h7v7H3z" />,
  // A lista das abas: a setinha para baixo.
  setinha: <path d="M4 6l4 4 4-4" />,
  // Fechar: o x.
  fechar: <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />,
  // O menu: os três tracinhos.
  menu: <path d="M2.5 4h11M2.5 8h11M2.5 12h6.5" />,
  // Mais opções: os três pontinhos.
  mais: (
    <g fill="currentColor" stroke="none">
      <circle cx="3" cy="8" r="1.3" />
      <circle cx="8" cy="8" r="1.3" />
      <circle cx="13" cy="8" r="1.3" />
    </g>
  ),
  // Localizar.
  lupa: (
    <>
      <circle cx="7" cy="7" r="4.2" />
      <path d="M10.2 10.2L13.5 13.5" />
    </>
  ),
  // Riscado: o "S" com o traço no meio.
  tachado: <path d="M11 4.6C10.4 3.5 9.3 3 8 3 6.3 3 5 3.8 5 5.2c0 .8.4 1.3 1 1.7M5 11.2c.5 1.2 1.700 1.800 3.100 1.800 1.700 0 3-.8 3-2.300 0-.700-.300-1.200-.800-1.600M2.5 8h11" />,
  // Marca-texto: a caneta e o traço dela.
  realce: <path d="M5.5 8.5l5-6 3 2.5-5 6H6zM5.5 8.5L4.5 11H6M2.5 13.5h11" />,
  // Nota de rodapé: a folha do texto com a linha e o número embaixo.
  rodape: <path d="M3 3h10M3 6h7M3 9.5h4M9.800 10.5l1.700-1.200v4.700" />,
  // Sublinhado: o "U" com o traço embaixo.
  sublinhado: <path d="M4.5 2.5v4.500a3.500 3.500 0 007 0V2.500M3.500 13.500h9" />,
  // Sobrescrito e subscrito: o "x" com o "2" no alto ou embaixo.
  sobrescrito: <path d="M2.500 6l5.500 7M8 6l-5.500 7M10.500 3.600c.3-.8 2.800-1 2.800.500 0 1-2.800 2-2.800 3h2.900" />,
  subscrito: <path d="M2.500 3l5.500 7M8 3l-5.500 7M10.500 9.600c.3-.8 2.800-1 2.800.500 0 1-2.800 2-2.800 3h2.900" />,
  // Limpar formatação: o "T" riscado.
  limpar: <path d="M4 3.500h8.500M8.200 3.500L6.800 12.500M2.500 2.500l11 11" />,
  // Link.
  vinculo: (
    <>
      <path d="M6.6 9.4l2.8-2.8" />
      <path d="M7.2 4.9l1.3-1.3a2.5 2.5 0 013.6 3.6l-1.3 1.3" />
      <path d="M8.8 11.1l-1.3 1.3a2.5 2.5 0 01-3.6-3.6l1.3-1.3" />
    </>
  )
};

export function Icone({ nome }: { nome: NomeDoIcone }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={TAMANHO}
      height={TAMANHO}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {DESENHOS[nome]}
    </svg>
  );
}
