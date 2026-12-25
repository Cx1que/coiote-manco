import type { Olhar } from '@coiote/compartilhado';
import { Vector3 } from 'three';
import { lugarDoJogador, type Lugar } from './disposicao';

/** Altura do meio do rosto de quem está sentado. */
const ALTURA_DO_ROSTO = 1.22;

/** Ponto do rosto de um jogador ou do dealer, na cena. */
export function rostoNoLugar(lugar: Lugar): Vector3 {
  return new Vector3(lugar.posicao.x, lugar.posicao.y + ALTURA_DO_ROSTO, lugar.posicao.z);
}

/** Quanto virar a cabeça, a partir de um lugar da mesa, para encarar um ponto da cena. */
export function olharParaOPonto(lugar: Lugar, ponto: Vector3, alturaDosOlhos = ALTURA_DO_ROSTO): Olhar {
  const distanciaX = ponto.x - lugar.posicao.x;
  const distanciaZ = ponto.z - lugar.posicao.z;
  const giroNaCena = Math.atan2(distanciaX, distanciaZ);
  const diferenca = giroNaCena - lugar.giro;
  return {
    // Traz a diferença para o intervalo de -180 a 180 graus: sempre pelo lado mais curto.
    giro: Math.atan2(Math.sin(diferenca), Math.cos(diferenca)),
    inclinacao: Math.atan2(lugar.posicao.y + alturaDosOlhos - ponto.y, Math.hypot(distanciaX, distanciaZ)),
  };
}

export function olharEntreLugares(assentoDeQuemOlha: number, assentoDoAlvo: number): Olhar {
  return olharParaOPonto(lugarDoJogador(assentoDeQuemOlha), rostoNoLugar(lugarDoJogador(assentoDoAlvo)));
}
