type Armazem = 'localStorage' | 'sessionStorage';

/** Em navegação privada ou com cookies bloqueados o navegador recusa; o jogo segue sem lembrar. */
export function lerGuardado<Conteudo>(armazem: Armazem, chave: string): Conteudo | null {
  try {
    return JSON.parse(window[armazem].getItem(chave) ?? 'null') as Conteudo | null;
  } catch {
    return null;
  }
}

export function guardar(armazem: Armazem, chave: string, conteudo: unknown): void {
  try {
    window[armazem].setItem(chave, JSON.stringify(conteudo));
  } catch {
    // Sem espaço ou sem permissão: só não lembra na próxima visita.
  }
}

export function apagarGuardado(armazem: Armazem, chave: string): void {
  try {
    window[armazem].removeItem(chave);
  } catch {
    // Não havia nada guardado.
  }
}
