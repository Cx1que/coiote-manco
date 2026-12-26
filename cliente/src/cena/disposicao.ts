import { Vector3 } from 'three';

/** Medidas da mesa e dos lugares, em metros. O centro da mesa é a origem da cena. */
export const RAIO_DO_FELTRO = 0.735;
export const ALTURA_DA_MESA = 0.76;
const RAIO_DAS_CADEIRAS = 1.07;
const RAIO_DO_DEALER = 1.05;

/** Distância do centro da mesa até cada coisa na frente de um jogador. */
export const RAIO_DAS_CARTAS = 0.515;
export const RAIO_DAS_APOSTAS = 0.345;
export const RAIO_DO_MONTE = 0.6;
/** O monte de fichas fica à direita das cartas, onde a mão direita alcança. */
export const DESVIO_DO_MONTE = 0.175;

/** Um pouco maiores que as de verdade, para dar para ler do outro lado da mesa. */
export const LARGURA_DA_CARTA = 0.07;
export const COMPRIMENTO_DA_CARTA = 0.1;

/** Olhos de quem joga, no espaço do personagem: um pouco acima dos de verdade, para enxergar a mesa por cima das mãos. */
export const POSICAO_DOS_OLHOS = [0, 1.34, 0.16] as const;
export const POSICAO_DO_LUSTRE = [0, 2.42, 0] as const;
/** De onde vem a luz do desenho: mais baixa que o lustre, para o rosto de quem olha para a mesa não ficar na sombra. */
export const POSICAO_DA_LUZ = [0, 1.9, 0] as const;

/** O dealer fica no fundo (270 graus); a cadeira 2, de frente para ele (90 graus). */
const ANGULO_DO_DEALER = (270 * Math.PI) / 180;
const ANGULOS_DAS_CADEIRAS = [-30, 30, 90, 150, 210].map((graus) => (graus * Math.PI) / 180);

export interface Lugar {
  posicao: Vector3;
  /** Giro que deixa o corpo de frente para o centro da mesa. */
  giro: number;
}

export function anguloDaCadeira(assento: number): number {
  return ANGULOS_DAS_CADEIRAS[assento] ?? ANGULOS_DAS_CADEIRAS[2]!;
}

function lugarNoAngulo(angulo: number, raio: number, altura = 0): Lugar {
  return {
    posicao: new Vector3(Math.cos(angulo) * raio, altura, Math.sin(angulo) * raio),
    giro: Math.atan2(-Math.cos(angulo), -Math.sin(angulo)),
  };
}

export function lugarDoJogador(assento: number): Lugar {
  return lugarNoAngulo(anguloDaCadeira(assento), RAIO_DAS_CADEIRAS);
}

export function lugarDoDealer(): Lugar {
  return lugarNoAngulo(ANGULO_DO_DEALER, RAIO_DO_DEALER);
}

/** Ponto sobre a mesa visto por quem está naquele ângulo: distância do centro e desvio para a direita da pessoa. */
export function pontoNaMesa(angulo: number, raio: number, desvioParaDireita = 0, altura = 0): Vector3 {
  return new Vector3(
    Math.cos(angulo) * raio + Math.sin(angulo) * desvioParaDireita,
    ALTURA_DA_MESA + altura,
    Math.sin(angulo) * raio - Math.cos(angulo) * desvioParaDireita,
  );
}

/** Coisas de uso do dealer, que fica de costas para o bar. */
export const LUGAR_DO_BARALHO = new Vector3(0.135, ALTURA_DA_MESA, -0.6);
export const LUGAR_DO_DESCARTE = new Vector3(0.02, ALTURA_DA_MESA, -0.625);

/** Giro de uma carta ou ficha com a base virada para quem está naquele ângulo. */
export function giroViradoPara(angulo: number): number {
  return Math.PI / 2 - angulo;
}
