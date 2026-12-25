import { apagarGuardado, guardar, lerGuardado } from '../armazenamento';

const CHAVE_DA_CADEIRA = 'coiote-manco:cadeira';

interface CadeiraGuardada {
  codigo: string;
  /** Segredo que o servidor deu a quem sentou; é o que prova que a cadeira é desta pessoa. */
  chave: string;
}

export function guardarCadeira(cadeira: CadeiraGuardada): void {
  guardar('sessionStorage', CHAVE_DA_CADEIRA, cadeira);
  guardar('localStorage', CHAVE_DA_CADEIRA, cadeira);
}

/**
 * A aba lembra da própria cadeira. O navegador lembra da última, para quem fechou a aba sem
 * querer; nesse caso o servidor só devolve a cadeira se ela estiver sem ninguém.
 */
export function lembrarCadeira(codigo: string): { chave: string; mesmaAba: boolean } | null {
  for (const armazem of ['sessionStorage', 'localStorage'] as const) {
    const cadeira = lerGuardado<CadeiraGuardada>(armazem, CHAVE_DA_CADEIRA);
    if (cadeira?.codigo === codigo) return { chave: cadeira.chave, mesmaAba: armazem === 'sessionStorage' };
  }
  return null;
}

export function esquecerCadeira(): void {
  apagarGuardado('sessionStorage', CHAVE_DA_CADEIRA);
  apagarGuardado('localStorage', CHAVE_DA_CADEIRA);
}
