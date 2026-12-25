import type { Sorteio } from './baralho';

/** O código é o que vai no link do convite: fácil de ler em voz alta e de digitar. */
const PALAVRAS_DO_OESTE = [
  'coiote', 'ferradura', 'cascavel', 'mustang', 'pepita', 'xerife', 'forasteiro', 'espora', 'diligencia', 'poeira',
  'canyon', 'garimpo', 'bisao', 'laco', 'uisque', 'cacto', 'saloon', 'trilha', 'rancho', 'lampiao',
] as const;

const FORMATO_DO_CODIGO = /^[a-z]{3,12}-\d{4}$/;

export function sortearCodigo(sortear: Sorteio): string {
  const palavra = PALAVRAS_DO_OESTE[Math.floor(sortear() * PALAVRAS_DO_OESTE.length)]!;
  const numero = 1000 + Math.floor(sortear() * 9000);
  return `${palavra}-${numero}`;
}

/** Aceita maiúsculas e espaços em volta; devolve null se não parece um código de mesa. */
export function lerCodigo(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const codigo = texto.trim().toLowerCase();
  return FORMATO_DO_CODIGO.test(codigo) ? codigo : null;
}
