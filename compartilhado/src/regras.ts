/** Tudo o que dá para ajustar no jogo sem mexer na lógica. */
export const REGRAS = {
  /** Gente para abrir a primeira mão e para a mesa seguir depois dela. Quem chega mais tarde entra na mão seguinte. */
  minimoParaComecar: 2,
  minimoParaContinuar: 2,
  maximoDeJogadores: 5,

  fichasIniciais: 1000,
  /** Quem quebra ganha esta recarga e joga de barril até voltar às fichas iniciais. */
  fichasDaRecarga: 500,
  smallBlind: 10,
  bigBlind: 20,

  segundosPorJogada: 20,
} as const;

/**
 * Cadeiras em volta da mesa, no sentido em que o jogo anda. A cadeira 2 fica de frente para
 * o dealer; quem chega primeiro ocupa os lugares que deixam a mesa equilibrada.
 */
export const ORDEM_DOS_ASSENTOS = [2, 0, 4, 1, 3] as const;
