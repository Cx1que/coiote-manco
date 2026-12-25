import type { Olhar } from '@coiote/compartilhado';
import type { Vector3 } from 'three';
import { relogio } from '../tempo';
import { ANIMACOES, type NomeDaAnimacao } from './poses';

interface AnimacaoEmCurso {
  nome: NomeDaAnimacao;
  inicio: number;
  /** Posição do alvo na cena (a cabeça de um amigo, por exemplo). */
  alvo: Vector3 | null;
}

/**
 * Painel de comando de um personagem. Os acontecimentos da mesa mexem aqui, e o personagem
 * lê a cada quadro, sem precisar redesenhar a árvore do React.
 */
export class ControleDoPersonagem {
  animacao: AnimacaoEmCurso | null = null;
  olhar: Olhar = { giro: 0, inclinacao: 0 };
  /** Enquanto este instante não chega, o rosto fica sujo de tomate. */
  sujoDeTomateAte = 0;
  falandoAte = 0;

  tocar(nome: NomeDaAnimacao, alvo: Vector3 | null = null): void {
    this.animacao = { nome, inicio: relogio.agora(), alvo };
  }

  /** Reações automáticas não interrompem o que a pessoa escolheu fazer. */
  tocarSeEstiverLivre(nome: NomeDaAnimacao, alvo: Vector3 | null = null): void {
    if (!this.estaOcupado()) this.tocar(nome, alvo);
  }

  estaOcupado(): boolean {
    if (!this.animacao) return false;
    return relogio.agora() - this.animacao.inicio < ANIMACOES[this.animacao.nome].duracao;
  }

  falar(segundos: number): void {
    this.falandoAte = relogio.agora() + segundos;
  }
}
