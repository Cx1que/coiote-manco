import { relogio } from './tempo';

/** Última pancada na mesa: cartas e fichas dão um pulinho juntas. */
const pancada = { instante: -10 };

export function tremerMesa(): void {
  pancada.instante = relogio.agora();
}

export function alturaDoTremor(): number {
  const tempo = relogio.agora() - pancada.instante;
  if (tempo > 0.6) return 0;
  return Math.abs(Math.sin(tempo * 21)) * Math.exp(-tempo * 8) * 0.035;
}
