import type { MesaPublica } from '@coiote/compartilhado';
import { useEffect, useRef, useState } from 'react';

export interface TempoRestante {
  segundos: number;
  /** De 1 (acabou de começar) a 0 (tempo esgotado). */
  fracao: number;
}

const MILISSEGUNDOS_ENTRE_ATUALIZACOES = 200;

/** Conta o tempo no próprio navegador a partir do que a mesa informou. */
export function useTempoRestante(mesa: MesaPublica, duracaoEmSegundos: number): TempoRestante | null {
  const prazo = useRef<{ mesa: MesaPublica; termina: number } | null>(null);
  if (prazo.current?.mesa !== mesa) {
    prazo.current = mesa.tempoRestante === null ? null : { mesa, termina: Date.now() + mesa.tempoRestante };
  }
  const [, atualizar] = useState(0);
  const temPrazo = prazo.current !== null;

  useEffect(() => {
    if (!temPrazo) return;
    const intervalo = window.setInterval(() => atualizar((contagem) => contagem + 1), MILISSEGUNDOS_ENTRE_ATUALIZACOES);
    return () => window.clearInterval(intervalo);
  }, [temPrazo]);

  if (!prazo.current) return null;
  const milissegundos = Math.max(0, prazo.current.termina - Date.now());
  return { segundos: Math.ceil(milissegundos / 1000), fracao: Math.min(1, milissegundos / (duracaoEmSegundos * 1000)) };
}
