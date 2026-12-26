import type { ReactNode } from 'react';

function Desenho({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Traço de carimbo, de uma cor só: quem usa escolhe a tinta. */
export const Icones = {
  tomate: () => (
    <Desenho>
      <path d="M24 14c11-5 18 2 18 12s-8 16-18 16S6 36 6 26s7-17 18-12Z" />
      <path d="M24 15c-3-3-7-4-11-3M24 15c2-4 6-5 10-4M24 15V6" />
      <path d="M13 25c0-3 1-5 3-6" />
    </Desenho>
  ),
  copo: () => (
    <Desenho>
      <path d="M10 8h28l-3 33H13Z" />
      <path d="M11.5 23h25" />
      <path d="M20 30h7" />
    </Desenho>
  ),
  apontar: () => (
    <Desenho>
      <path d="M4 17h23c6 0 6 7 0 7h-5" />
      <path d="M27 17h13c5 0 5 7 0 7H29M22 24h9c5 0 5 7 0 7h-6M22 31h6c5 0 5 6 0 6H15L4 33" />
    </Desenho>
  ),
  fichas: () => (
    <Desenho>
      <ellipse cx="24" cy="15" rx="16" ry="8" />
      <path d="M8 15v9c0 4.4 7.2 8 16 8s16-3.6 16-8v-9M8 24v9c0 4.4 7.2 8 16 8s16-3.6 16-8v-9" />
    </Desenho>
  ),
  balao: () => (
    <Desenho>
      <path d="M7 8h34v24H25l-9 9v-9H7Z" />
      <path d="M15 17h18M15 24h11" />
    </Desenho>
  ),
  somLigado: () => (
    <Desenho>
      <path d="M6 18h8l11-9v30l-11-9H6Z" />
      <path d="M32 18c3 3.5 3 8.5 0 12M38 12c7 7 7 17 0 24" />
    </Desenho>
  ),
  somDesligado: () => (
    <Desenho>
      <path d="M6 18h8l11-9v30l-11-9H6Z" />
      <path d="M33 19l10 10M43 19L33 29" />
    </Desenho>
  ),
  musicaLigada: () => (
    <Desenho>
      <path d="M18 35V11l22-5v24" />
      <ellipse cx="13" cy="35" rx="5" ry="4.5" />
      <ellipse cx="35" cy="30" rx="5" ry="4.5" />
    </Desenho>
  ),
  musicaDesligada: () => (
    <Desenho>
      <path d="M18 35V11l22-5v24" />
      <ellipse cx="13" cy="35" rx="5" ry="4.5" />
      <ellipse cx="35" cy="30" rx="5" ry="4.5" />
      <path d="M6 6l36 36" strokeWidth="4" />
    </Desenho>
  ),
  placar: () => (
    <Desenho>
      <path d="M10 6h28v36H10ZM17 6v36" />
      <path d="M23 16h9M23 24h9M23 32h6" />
    </Desenho>
  ),
  chapeu: () => (
    <Desenho>
      <path d="M4 29c5 8 13 10 20 10s15-2 20-10c-4 2-7 2-10 1l-3-15c-1-5-4-4-7-2-3-2-6-3-7 2l-3 15c-3 1-6 1-10-1Z" />
      <path d="M15 26c6 3 12 3 18 0" />
    </Desenho>
  ),
  convidar: () => (
    <Desenho>
      <circle cx="18" cy="15" r="8" />
      <path d="M4 41c0-9 5-14 14-14s14 5 14 14M39 13v14M32 20h14" />
    </Desenho>
  ),
  dado: () => (
    <Desenho>
      <path d="M8 8h32v32H8Z" />
      <g fill="currentColor" stroke="none">
        <circle cx="16.5" cy="16.5" r="3.2" />
        <circle cx="31.5" cy="16.5" r="3.2" />
        <circle cx="24" cy="24" r="3.2" />
        <circle cx="16.5" cy="31.5" r="3.2" />
        <circle cx="31.5" cy="31.5" r="3.2" />
      </g>
    </Desenho>
  ),
  /** Uma seta que desce até a mesa redonda. */
  mesa: () => (
    <Desenho>
      <path d="M24 5v15M17 14l7 7 7-7" />
      <path d="M5 32a19 8 0 1 0 38 0 19 8 0 1 0-38 0Z" />
    </Desenho>
  ),
  combinacoes: () => (
    <Desenho>
      <path d="M8 9h14v20H8ZM26 9h14v20H26Z" />
      <path d="M8 38h32" />
    </Desenho>
  ),
  opcoes: () => (
    <Desenho>
      <path d="M8 13h32M8 24h32M8 35h32" />
    </Desenho>
  ),
  fechar: () => (
    <Desenho>
      <path d="M12 12l24 24M36 12L12 36" strokeWidth="4" />
    </Desenho>
  ),
};
