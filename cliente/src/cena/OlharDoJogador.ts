import type { Olhar } from '@coiote/compartilhado';

/** Posição de descanso: as minhas cartas embaixo, os amigos e o dealer em cima. */
const OLHAR_PADRAO: Olhar = { giro: 0, inclinacao: 0.31 };

const GIRO_MAXIMO = 1.95;
const INCLINACAO_MINIMA = -0.8;
const INCLINACAO_MAXIMA = 1.15;

/** Para onde a pessoa está virando a cabeça. A câmera e a interface leem daqui. */
export class OlharDoJogador {
  readonly alvo: Olhar = { ...OLHAR_PADRAO };
  readonly atual: Olhar = { ...OLHAR_PADRAO };
  private readonly ouvintes = new Set<() => void>();
  private longeDaMesa = false;

  girar(giro: number, inclinacao: number): void {
    this.mirarEm({ giro: this.alvo.giro + giro, inclinacao: this.alvo.inclinacao + inclinacao });
  }

  mirarEm({ giro, inclinacao }: Olhar): void {
    this.alvo.giro = Math.min(GIRO_MAXIMO, Math.max(-GIRO_MAXIMO, giro));
    this.alvo.inclinacao = Math.min(INCLINACAO_MAXIMA, Math.max(INCLINACAO_MINIMA, inclinacao));
    const estaLonge = Math.abs(this.alvo.giro) > 0.42 || Math.abs(this.alvo.inclinacao - OLHAR_PADRAO.inclinacao) > 0.42;
    if (estaLonge === this.longeDaMesa) return;
    this.longeDaMesa = estaLonge;
    this.ouvintes.forEach((ouvinte) => ouvinte());
  }

  voltarParaAMesa(): void {
    this.mirarEm(OLHAR_PADRAO);
  }

  assinar = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  };

  estaLongeDaMesa = (): boolean => this.longeDaMesa;
}
