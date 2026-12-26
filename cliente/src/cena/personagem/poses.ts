import { Vector3 } from 'three';
import { ALTURA_DA_MESA } from '../disposicao';
import { suavizar } from '../tempo';
import type { Expressao } from './Boneco';
import type { FormatoDaMao } from './dedos';

/** De onde a mão é medida: da mesa (parada) ou da cabeça, para acompanhar quando ela se mexe. */
type Apoio = 'mesa' | 'cabeca';

export interface PoseDaMao {
  /** Medida com o corpo em repouso; x positivo é a esquerda da pessoa e z, a frente. */
  pulso: Vector3;
  /** Para onde os dedos apontam. */
  dedos: Vector3;
  /** Para onde as costas da mão estão viradas. */
  dorso: Vector3;
  formato: FormatoDaMao;
  apoio: Apoio;
}

export interface Pose {
  direita: PoseDaMao;
  esquerda: PoseDaMao;
  /** Positivo leva o tronco para a frente, na direção da mesa. */
  inclinacaoDoTronco: number;
  tomboDoTronco: number;
  giroDoTronco: number;
  /** Quanto o corpo sobe, em metros: risada, soluço e respiração. */
  subida: number;
  /** Somados ao olhar da pessoa: positivo olha para baixo e para a esquerda. */
  inclinacaoDaCabeca: number;
  giroDaCabeca: number;
  tomboDaCabeca: number;
  /** 1 segue o olhar da pessoa; 0 deixa a animação mandar na cabeça. */
  atencao: number;
  /** De 0 a 1: chapéu levantado em um cumprimento. */
  chapeuLevantado: number;
  rosto: Record<Expressao, number>;
  /** De 0 a 1: lágrimas saltando dos olhos. */
  choro: number;
  naMao: 'nada' | 'copo' | 'tomate';
}

export interface ContextoDaAnimacao {
  /** Segundos desde o começo da animação. */
  tempo: number;
  /** Alvo da animação, no espaço do próprio personagem. */
  alvo: Vector3 | null;
}

interface Animacao {
  duracao: number;
  aplicar: (pose: Pose, contexto: ContextoDaAnimacao) => void;
}

const { sin: seno, abs: modulo, exp, PI } = Math;

const CALMO: Record<Expressao, number> = { piscar: 0, sorriso: 0, abrir: 0, surpresa: 0, brava: 0, triste: 0 };

function novaPoseDaMao(): PoseDaMao {
  return { pulso: new Vector3(), dedos: new Vector3(0, 0, 1), dorso: new Vector3(0, 1, 0), formato: 'relaxada', apoio: 'mesa' };
}

export function novaPose(): Pose {
  return {
    direita: novaPoseDaMao(),
    esquerda: novaPoseDaMao(),
    inclinacaoDoTronco: 0,
    tomboDoTronco: 0,
    giroDoTronco: 0,
    subida: 0,
    inclinacaoDaCabeca: 0,
    giroDaCabeca: 0,
    tomboDaCabeca: 0,
    atencao: 1,
    chapeuLevantado: 0,
    rosto: { ...CALMO },
    choro: 0,
    naMao: 'nada',
  };
}

type Coordenadas = readonly [number, number, number];

function moverMao(mao: PoseDaMao, pulso: Coordenadas, dedos: Coordenadas, dorso: Coordenadas, formato: FormatoDaMao, apoio: Apoio = 'mesa'): void {
  mao.pulso.set(...pulso);
  mao.dedos.set(...dedos);
  mao.dorso.set(...dorso);
  mao.formato = formato;
  mao.apoio = apoio;
}

function fazerCara(pose: Pose, expressoes: Partial<Record<Expressao, number>>): void {
  Object.assign(pose.rosto, CALMO, expressoes);
}

/** Altura do pulso com a mão pousada na mesa. */
const POUSADA = ALTURA_DA_MESA + 0.044;

// ---------------------------------------------------------------------------
// Descanso
// ---------------------------------------------------------------------------

export function poseDeDescanso(pose: Pose, tempo: number, eDealer: boolean): void {
  const respiracao = seno(tempo * 1.5);
  const balanco = seno(tempo * 0.37) * 0.6 + seno(tempo * 0.23 + 2) * 0.4;
  if (eDealer) {
    moverMao(pose.direita, [-0.15, POUSADA, 0.36], [0.25, -0.14, 1], [0, 1, 0.1], 'relaxada');
    moverMao(pose.esquerda, [0.15, POUSADA, 0.35], [-0.25, -0.14, 1], [0, 1, 0.1], 'relaxada');
  } else {
    // A direita descansa na beirada, atrás das fichas; a esquerda, do lado das cartas.
    moverMao(pose.direita, [-0.205, POUSADA + 0.022, 0.285], [0.2, -0.24, 1], [-0.12, 1, 0.24], 'relaxada');
    moverMao(pose.esquerda, [0.165, POUSADA + 0.004, 0.355], [-0.52, -0.14, 1], [0.12, 1, 0.14], 'relaxada');
  }
  pose.inclinacaoDoTronco = 0.04 + respiracao * 0.006 + balanco * 0.012;
  pose.tomboDoTronco = balanco * 0.014;
  pose.giroDoTronco = 0;
  pose.subida = respiracao * 0.0022;
  pose.inclinacaoDaCabeca = 0;
  pose.giroDaCabeca = 0;
  pose.tomboDaCabeca = seno(tempo * 0.51) * 0.025;
  pose.atencao = 1;
  pose.chapeuLevantado = 0;
  pose.choro = 0;
  fazerCara(pose, {});
  pose.naMao = 'nada';
}

// ---------------------------------------------------------------------------
// Medidas úteis
// ---------------------------------------------------------------------------

const OMBRO_DIREITO: Coordenadas = [-0.176, 0.962, 0.025];
const direcaoDoAlvo = new Vector3();

/** Direção do ombro direito até o alvo; sem alvo, para o outro lado da mesa. */
function mirar(alvo: Vector3 | null): Vector3 {
  direcaoDoAlvo.set(alvo?.x ?? 0, alvo?.y ?? 1.1, alvo?.z ?? 1.9);
  direcaoDoAlvo.x -= OMBRO_DIREITO[0];
  direcaoDoAlvo.y -= OMBRO_DIREITO[1];
  direcaoDoAlvo.z -= OMBRO_DIREITO[2];
  return direcaoDoAlvo.normalize();
}

/** Ponto a uma certa distância do ombro direito, na direção do alvo. */
const alcancar = (direcao: Vector3, distancia: number): Coordenadas => [
  OMBRO_DIREITO[0] + direcao.x * distancia,
  OMBRO_DIREITO[1] + direcao.y * distancia,
  OMBRO_DIREITO[2] + direcao.z * distancia,
];

const giroAteOAlvo = (alvo: Vector3 | null) => (alvo ? Math.atan2(alvo.x, alvo.z) : 0);
const misturar = (de: number, para: number, fracao: number) => de + (para - de) * fracao;
/** Sobe de 0 a 1 e volta a 0, com um tempo parado no alto. */
const idaEVolta = (tempo: number, sobe: number, desce: number, passo = 0.35) => suavizar(tempo, sobe, sobe + passo) * (1 - suavizar(tempo, desce - passo, desce));

// ---------------------------------------------------------------------------
// Emotes
// ---------------------------------------------------------------------------

/** Toque na aba do chapéu; quem está sem chapéu leva a mão à testa do mesmo jeito. */
const cumprimentar: Animacao = {
  duracao: 2.4,
  aplicar(pose, { tempo }) {
    const toque = idaEVolta(tempo, 0.55, 1.65, 0.3);
    moverMao(pose.direita, [-0.215, 1.262 + toque * 0.03, 0.205], [0.3, 0.9, 0.12], [-0.75, 0.1, 0.6], 'pinca', 'cabeca');
    pose.chapeuLevantado = toque;
    pose.inclinacaoDaCabeca = toque * 0.24;
    pose.inclinacaoDoTronco = 0.04 + toque * 0.05;
    fazerCara(pose, { sorriso: 0.75 });
  },
};

const aplaudir: Animacao = {
  duracao: 2.8,
  aplicar(pose, { tempo }) {
    const abertura = modulo(seno(tempo * 10.5));
    const afastamento = 0.03 + abertura * 0.085;
    moverMao(pose.direita, [-afastamento, 0.985, 0.3], [0.1, 0.72, 0.7], [-1, 0.12, 0.1], 'espalmada');
    moverMao(pose.esquerda, [afastamento, 0.96, 0.31], [-0.12, 0.66, 0.76], [1, 0.12, 0.1], 'espalmada');
    pose.subida = modulo(seno(tempo * 5.25)) * 0.004;
    pose.inclinacaoDaCabeca = -0.05;
    fazerCara(pose, { sorriso: 1, abrir: 0.35 });
  },
};

const rir: Animacao = {
  duracao: 3.4,
  aplicar(pose, { tempo }) {
    const sacudida = seno(tempo * 21) * (1 - suavizar(tempo, 2.6, 3.3));
    const vaiParaAFrente = suavizar(tempo, 1.2, 1.75);
    const tapa = vaiParaAFrente * modulo(seno(tempo * 6.4));
    moverMao(pose.direita, [-0.03, 0.86, 0.215], [1, 0.12, 0.15], [0.05, 0.1, 1], 'espalmada');
    moverMao(pose.esquerda, [0.21, POUSADA + tapa * 0.13, 0.41], [-0.15, tapa * 0.5 - 0.06, 1], [0.1, 1, -0.1], 'espalmada');
    pose.inclinacaoDoTronco = -0.13 + vaiParaAFrente * 0.34 + sacudida * 0.012;
    pose.subida = modulo(sacudida) * 0.006;
    pose.inclinacaoDaCabeca = -0.34 + vaiParaAFrente * 0.4 + sacudida * 0.022;
    pose.tomboDaCabeca = seno(tempo * 3.2) * 0.08;
    pose.atencao = 0.4;
    fazerCara(pose, { sorriso: 1.25, abrir: 1.05 + sacudida * 0.18, piscar: 0.5 });
  },
};

const chorar: Animacao = {
  duracao: 4,
  aplicar(pose, { tempo }) {
    const soluco = modulo(seno(tempo * 4.9)) ** 3;
    // Punhos nas bochechas, para o choro aparecer.
    const esfregada = seno(tempo * 9) * 0.008;
    moverMao(pose.direita, [-0.152, 1.085 + esfregada, 0.205], [0.28, 1, 0.1], [-0.75, 0.1, 0.7], 'punho', 'cabeca');
    moverMao(pose.esquerda, [0.152, 1.085 - esfregada, 0.205], [-0.28, 1, 0.1], [0.75, 0.1, 0.7], 'punho', 'cabeca');
    pose.inclinacaoDoTronco = 0.2 - soluco * 0.04;
    pose.subida = soluco * 0.01;
    pose.inclinacaoDaCabeca = 0.12 - soluco * 0.14;
    pose.atencao = 0.3;
    pose.choro = 1;
    fazerCara(pose, { triste: 1.2, piscar: 0.8, abrir: 0.45 + soluco * 0.5 });
  },
};

/** Momentos em que os punhos encostam na mesa; a mesa treme nesses instantes. */
export const BATIDAS_NA_MESA = [0.46, 1.04, 1.5] as const;

const baterNaMesa: Animacao = {
  duracao: 2.1,
  aplicar(pose, { tempo }) {
    const proximaBatida = BATIDAS_NA_MESA.find((batida) => tempo < batida);
    const batidaAnterior = [...BATIDAS_NA_MESA].reverse().find((batida) => tempo >= batida) ?? 0;
    const progresso = proximaBatida ? (tempo - batidaAnterior) / (proximaBatida - batidaAnterior) : 0;
    // Sobe devagar e desce de uma vez.
    const subida = proximaBatida ? suavizar(progresso, 0, 0.62) * (1 - suavizar(progresso, 0.74, 1)) : 0;
    const altura = POUSADA + 0.004 + subida * 0.25;
    moverMao(pose.direita, [-0.19, altura, 0.4 - subida * 0.05], [0.08, 0.05 + subida * 0.7, 1], [-1, 0.2, 0], 'punho');
    moverMao(pose.esquerda, [0.19, altura, 0.4 - subida * 0.05], [-0.08, 0.05 + subida * 0.7, 1], [1, 0.2, 0], 'punho');
    pose.inclinacaoDoTronco = 0.17 - subida * 0.2;
    pose.inclinacaoDaCabeca = 0.06 - subida * 0.14;
    fazerCara(pose, { brava: 1.25, abrir: 0.55 });
  },
};

const apontar: Animacao = {
  duracao: 2.5,
  aplicar(pose, { tempo, alvo }) {
    const direcao = mirar(alvo);
    const cutucada = modulo(seno(tempo * 7)) * 0.045;
    moverMao(pose.direita, alcancar(direcao, 0.42 + cutucada), [direcao.x, direcao.y, direcao.z], [-0.2, 1, 0], 'apontando');
    pose.giroDoTronco = giroAteOAlvo(alvo) * 0.35;
    pose.inclinacaoDoTronco = 0.12;
    pose.tomboDaCabeca = -0.06;
    fazerCara(pose, { sorriso: 0.6, brava: 0.35 });
  },
};

// ---------------------------------------------------------------------------
// Provocações
// ---------------------------------------------------------------------------

/** Instante em que o tomate sai da mão. */
export const SAIDA_DO_TOMATE = 0.5;

const jogarTomate: Animacao = {
  duracao: 1.35,
  aplicar(pose, { tempo, alvo }) {
    const direcao = mirar(alvo);
    const preparacao = suavizar(tempo, 0, 0.32);
    const lancamento = suavizar(tempo, 0.36, 0.52);
    const [longeX, longeY, longeZ] = alcancar(direcao, 0.46);
    moverMao(
      pose.direita,
      [
        misturar(misturar(-0.185, -0.36, preparacao), longeX, lancamento),
        misturar(misturar(0.86, 1.24, preparacao), longeY, lancamento),
        misturar(misturar(0.38, -0.04, preparacao), longeZ, lancamento),
      ],
      [direcao.x * lancamento, 1 - lancamento * 0.75, direcao.z * lancamento - (1 - lancamento) * 0.5],
      [-0.3 * (1 - lancamento), lancamento, -(1 - lancamento)],
      tempo < SAIDA_DO_TOMATE ? 'segurando' : 'aberta',
    );
    const recuo = preparacao * (1 - lancamento);
    pose.giroDoTronco = giroAteOAlvo(alvo) * 0.4 - recuo * 0.32 + lancamento * 0.22;
    pose.inclinacaoDoTronco = -0.06 * recuo + 0.17 * lancamento;
    fazerCara(pose, lancamento > 0.5 ? { sorriso: 1, abrir: 0.6 } : { sorriso: 0.5, brava: 0.5 });
    pose.naMao = tempo < SAIDA_DO_TOMATE ? 'tomate' : 'nada';
  },
};

const levarTomate: Animacao = {
  duracao: 2.7,
  aplicar(pose, { tempo }) {
    const tranco = exp(-tempo * 5);
    const limpa = idaEVolta(tempo, 0.65, 2.3, 0.35);
    const esfregada = seno(tempo * 11) * 0.018 * limpa;
    moverMao(
      pose.direita,
      [misturar(-0.24, -0.075 + esfregada, limpa), misturar(0.95, 1.125, limpa), misturar(0.34, 0.262, limpa)],
      [0.2, 1, 0.1],
      [-0.4, 0, 1],
      'cunha',
      limpa > 0.5 ? 'cabeca' : 'mesa',
    );
    moverMao(pose.esquerda, [0.27, POUSADA + 0.07 * (1 - suavizar(tempo, 1.2, 1.6)), 0.38], [0.35, 0.25, 1], [0.1, 1, -0.3], 'aberta');
    pose.inclinacaoDoTronco = -0.17 * tranco + 0.03;
    pose.inclinacaoDaCabeca = -0.5 * tranco + 0.1 * limpa;
    pose.giroDaCabeca = seno(tempo * 16) * 0.17 * suavizar(tempo, 0.15, 0.3) * (1 - suavizar(tempo, 0.5, 0.7));
    pose.atencao = 1 - tranco * 0.6;
    fazerCara(pose, tempo < 0.7 ? { surpresa: 1.2, abrir: 0.9, piscar: 0.6 * tranco } : { brava: 1.2, piscar: 0.6 * limpa });
  },
};

/** Instante do tim-tim. */
export const TIM_TIM = 0.78;

const brindar: Animacao = {
  duracao: 3.1,
  aplicar(pose, { tempo, alvo }) {
    const direcao = mirar(alvo);
    const levantada = suavizar(tempo, 0.12, 0.62) * (1 - suavizar(tempo, 1.1, 1.5));
    const gole = suavizar(tempo, 1.15, 1.6) * (1 - suavizar(tempo, 2.35, 2.85));
    const naMesa = Math.max(0, 1 - levantada - gole);
    const toque = exp(-(((tempo - TIM_TIM) / 0.07) ** 2)) * 0.03;
    const [longeX, longeY, longeZ] = alcancar(direcao, 0.41 + toque);
    pose.direita.pulso.set(
      COPO_POUSADO[0] * naMesa + longeX * levantada - 0.105 * gole,
      COPO_POUSADO[1] * naMesa + (longeY + 0.06) * levantada + 1.135 * gole,
      COPO_POUSADO[2] * naMesa + longeZ * levantada + 0.245 * gole,
    );
    pose.direita.dedos.set(0.3 + gole * 0.55, 0.02 + gole * 0.62, 1 - gole * 0.75);
    pose.direita.dorso.set(-1, 0.05 - gole * 0.1, 0.3 + gole * 0.4);
    pose.direita.formato = 'segurando';
    pose.direita.apoio = 'mesa';
    pose.naMao = tempo > 0.1 && tempo < 2.92 ? 'copo' : 'nada';
    pose.giroDoTronco = giroAteOAlvo(alvo) * 0.3 * levantada;
    pose.inclinacaoDoTronco = 0.05 + levantada * 0.11 - gole * 0.09;
    pose.inclinacaoDaCabeca = -gole * 0.3;
    pose.atencao = 1 - gole * 0.75;
    fazerCara(pose, gole > 0.5 ? { piscar: 0.8, abrir: 0.25 } : { sorriso: 1, abrir: levantada * 0.4 });
  },
};

/** Onde o pulso fica para pegar o copo que está em cima da mesa. */
const COPO_POUSADO: Coordenadas = [-0.29, POUSADA + 0.012, 0.33];

// ---------------------------------------------------------------------------
// Jogadas
// ---------------------------------------------------------------------------

/** Momentos em que os nós dos dedos batem na mesa para passar a vez. */
export const TOQUES_AO_PASSAR = [0.3, 0.52] as const;

const passar: Animacao = {
  duracao: 0.95,
  aplicar(pose, { tempo }) {
    const perto = Math.min(...TOQUES_AO_PASSAR.map((toque) => modulo(tempo - toque)));
    const altura = Math.min(1, perto / 0.11) * 0.05;
    moverMao(pose.direita, [-0.13, POUSADA + 0.012 + altura, 0.44], [0.12, -0.35 + altura * 4, 1], [-0.1, 1, 0.3], 'punho');
    pose.inclinacaoDoTronco = 0.08;
  },
};

const empurrarFichas: Animacao = {
  duracao: 1.15,
  aplicar(pose, { tempo, alvo }) {
    const empurrao = suavizar(tempo, 0.2, 0.55) * (1 - suavizar(tempo, 0.75, 1.1));
    const direcao = mirar(alvo);
    moverMao(
      pose.direita,
      [-0.185 + (0.09 + direcao.x * 0.1) * empurrao, POUSADA + 0.004, 0.36 + empurrao * 0.17],
      [0.25 + direcao.x * 0.4, -0.2, 1],
      [-0.55, 0.8, -0.15],
      'cunha',
    );
    pose.inclinacaoDoTronco = 0.04 + empurrao * 0.13;
    pose.giroDoTronco = empurrao * 0.08;
  },
};

/** Todas as fichas para o meio, com as duas mãos. */
const empurrarTudo: Animacao = {
  duracao: 1.7,
  aplicar(pose, { tempo }) {
    const empurrao = suavizar(tempo, 0.35, 0.8) * (1 - suavizar(tempo, 1.2, 1.65));
    moverMao(pose.direita, [-0.2 + empurrao * 0.06, POUSADA + 0.006, 0.34 + empurrao * 0.2], [0.3, -0.12, 1], [-0.7, 0.7, -0.1], 'cunha');
    moverMao(pose.esquerda, [0.18 - empurrao * 0.06, POUSADA + 0.006, 0.34 + empurrao * 0.2], [-0.3, -0.12, 1], [0.7, 0.7, -0.1], 'cunha');
    pose.inclinacaoDoTronco = 0.03 + empurrao * 0.2;
    pose.inclinacaoDaCabeca = -empurrao * 0.1;
    fazerCara(pose, { brava: 0.7, sorriso: 0.3 });
  },
};

const desistir: Animacao = {
  duracao: 1.1,
  aplicar(pose, { tempo }) {
    const arremesso = suavizar(tempo, 0.28, 0.46);
    const volta = suavizar(tempo, 0.7, 1.05);
    moverMao(
      pose.direita,
      [-0.07 + arremesso * 0.035, POUSADA + 0.012 + arremesso * 0.035 * (1 - volta), 0.41 + arremesso * 0.13 * (1 - volta)],
      [0.1 + arremesso * 0.25, -0.2 + arremesso * 0.35, 1],
      [-0.3 + arremesso * 0.5, 1, 0],
      arremesso > 0.6 ? 'aberta' : 'pinca',
    );
    pose.inclinacaoDoTronco = 0.07 - volta * 0.08;
    pose.giroDaCabeca = seno(tempo * 7) * 0.05 * arremesso;
    fazerCara(pose, { triste: 0.45 * arremesso });
  },
};

/** Levanta só a pontinha das cartas para conferir. */
const espiar: Animacao = {
  duracao: 2.3,
  aplicar(pose, { tempo }) {
    const levanta = idaEVolta(tempo, 0.45, 1.8, 0.25);
    moverMao(pose.direita, [-0.083, POUSADA + 0.004 + levanta * 0.012, 0.385], [0.3, -0.22 + levanta * 0.16, 1], [-0.3, 1, 0.05], levanta > 0.4 ? 'pinca' : 'cunha');
    moverMao(pose.esquerda, [0.092, POUSADA + 0.012, 0.42], [-0.62, -0.12, 0.8], [0.15, 0.75, 0.65], 'cunha');
    pose.inclinacaoDoTronco = 0.04 + levanta * 0.12;
    pose.inclinacaoDaCabeca = levanta * 0.4;
    pose.atencao = 1 - levanta * 0.8;
    pose.rosto.brava = levanta * 0.15;
  },
};

const mostrarCartas: Animacao = {
  duracao: 1.2,
  aplicar(pose, { tempo }) {
    const vira = suavizar(tempo, 0.25, 0.6) * (1 - suavizar(tempo, 0.8, 1.15));
    moverMao(pose.direita, [-0.09 + vira * 0.05, POUSADA + 0.012 + seno(vira * PI) * 0.03, 0.4 + vira * 0.07], [0.2, -0.15, 1], [-0.2 - vira * 0.6, 1 - vira * 0.8, vira * 0.3], vira > 0.3 ? 'pinca' : 'cunha');
    pose.inclinacaoDoTronco = 0.05 + vira * 0.08;
  },
};

const puxarFichas: Animacao = {
  duracao: 2.4,
  aplicar(pose, { tempo }) {
    const alcance = suavizar(tempo, 0.1, 0.5) * (1 - suavizar(tempo, 0.75, 1.6));
    const abertura = 0.17 + alcance * 0.06;
    moverMao(pose.direita, [-abertura, POUSADA + 0.004, 0.37 + alcance * 0.17], [0.55, -0.12, 1], [-0.8, 0.55, 0.25], 'cunha');
    moverMao(pose.esquerda, [abertura, POUSADA + 0.004, 0.37 + alcance * 0.17], [-0.55, -0.12, 1], [0.8, 0.55, 0.25], 'cunha');
    pose.inclinacaoDoTronco = 0.03 + alcance * 0.2;
    fazerCara(pose, { sorriso: 1.15, abrir: 0.3 + alcance * 0.3 });
  },
};

// ---------------------------------------------------------------------------
// Reações
// ---------------------------------------------------------------------------

const comemorar: Animacao = {
  duracao: 2.9,
  aplicar(pose, { tempo }) {
    const soco = modulo(seno(tempo * 6.2));
    moverMao(pose.direita, [-0.29, 1.12 + soco * 0.14, 0.2], [0.12, 1, -0.05], [-0.25, 0.1, -1], 'punho');
    moverMao(pose.esquerda, [0.2, POUSADA, 0.4], [-0.2, -0.06, 1], [0.1, 1, 0.05], 'punho');
    pose.subida = soco * 0.02;
    pose.inclinacaoDoTronco = -0.05 + soco * 0.03;
    pose.inclinacaoDaCabeca = -0.14;
    pose.atencao = 0.6;
    fazerCara(pose, { sorriso: 1.3, abrir: 1, surpresa: 0.4 });
  },
};

/** Não acredita na carta que virou: mão no rosto e a cabeça balançando. */
const lamentar: Animacao = {
  duracao: 3,
  aplicar(pose, { tempo }) {
    const negacao = seno(tempo * 5.6) * suavizar(tempo, 0.6, 1) * (1 - suavizar(tempo, 2.3, 2.8));
    moverMao(pose.direita, [-0.052, 1.118, 0.268], [0.16, 1, -0.08], [-0.2, 0.05, 1], 'cunha', 'cabeca');
    moverMao(pose.esquerda, [0.15, POUSADA, 0.38], [-0.6, -0.08, 1], [0.1, 1, 0], 'relaxada');
    pose.inclinacaoDoTronco = 0.1;
    pose.inclinacaoDaCabeca = 0.3;
    pose.giroDaCabeca = negacao * 0.14;
    pose.atencao = 0.15;
    fazerCara(pose, tempo < 0.5 ? { surpresa: 1.1, abrir: 0.8 } : { triste: 1.1, piscar: 0.9 });
  },
};

// ---------------------------------------------------------------------------
// Dealer
// ---------------------------------------------------------------------------

/** Tira a carta do baralho, à esquerda, e lança para quem vai receber. */
const distribuir: Animacao = {
  duracao: 0.42,
  aplicar(pose, { tempo, alvo }) {
    const avanco = suavizar(tempo, 0, 0.24);
    const direcao = mirar(alvo);
    moverMao(pose.esquerda, [0.12, POUSADA + 0.02, 0.36], [-0.75, 0, 0.8], [0.2, 0.3, 1], 'segurando');
    moverMao(
      pose.direita,
      [misturar(0.02, -0.12 + direcao.x * 0.2, avanco), POUSADA + 0.03 + seno(avanco * PI) * 0.025, misturar(0.37, 0.4 + direcao.z * 0.11, avanco)],
      [misturar(0.7, direcao.x, avanco), -0.08, 1],
      [-0.1, 1, 0.1],
      avanco > 0.7 ? 'aberta' : 'pinca',
    );
    pose.inclinacaoDoTronco = 0.07 + avanco * 0.03;
    pose.giroDoTronco = giroAteOAlvo(alvo) * 0.18 * avanco;
  },
};

/** Vira uma carta comunitária no meio da mesa. */
const virarCarta: Animacao = {
  duracao: 0.9,
  aplicar(pose, { tempo, alvo }) {
    const avanco = suavizar(tempo, 0, 0.3) * (1 - suavizar(tempo, 0.55, 0.88));
    const lado = alvo ? Math.max(-0.12, Math.min(0.12, alvo.x)) : 0;
    moverMao(pose.esquerda, [0.12, POUSADA + 0.02, 0.36], [-0.75, 0, 0.8], [0.2, 0.3, 1], 'segurando');
    moverMao(pose.direita, [misturar(0.02, lado - 0.05, avanco), POUSADA + 0.02 + seno(avanco * PI) * 0.03, misturar(0.37, 0.56, avanco)], [0.12, -0.18, 1], [-0.2 - avanco * 0.3, 1, 0], 'pinca');
    pose.inclinacaoDoTronco = 0.06 + avanco * 0.17;
  },
};

// ---------------------------------------------------------------------------
// Manias: o que cada um faz sozinho enquanto espera
// ---------------------------------------------------------------------------

const cocarOQueixo: Animacao = {
  duracao: 3.6,
  aplicar(pose, { tempo }) {
    const esfregada = seno(tempo * 7.5) * 0.007;
    moverMao(pose.direita, [-0.072, 0.952 + esfregada, 0.262], [0.3, 1, -0.06], [-0.55, -0.1, 1], 'pinca', 'cabeca');
    pose.inclinacaoDoTronco = 0.09;
    pose.tomboDaCabeca = 0.05;
    pose.rosto.brava = 0.3;
  },
};

const ajeitarOChapeu: Animacao = {
  duracao: 2.2,
  aplicar(pose, { tempo }) {
    const puxao = idaEVolta(tempo, 0.6, 1.6, 0.3);
    moverMao(pose.direita, [-0.215, 1.262 - puxao * 0.01, 0.205], [0.3, 0.9, 0.12], [-0.75, 0.1, 0.6], 'pinca', 'cabeca');
    pose.inclinacaoDaCabeca = 0.08 + puxao * 0.08;
  },
};

const tamborilar: Animacao = {
  duracao: 3.2,
  aplicar(pose, { tempo }) {
    const batida = seno(tempo * 13) > 0;
    moverMao(pose.esquerda, [0.15, POUSADA + 0.004, 0.39], [-0.5, batida ? -0.16 : -0.08, 1], [0.1, 1, 0.1], batida ? 'cunha' : 'relaxada');
  },
};

const mexerNasFichas: Animacao = {
  duracao: 4.2,
  aplicar(pose, { tempo }) {
    const troca = seno(tempo * 5.5);
    moverMao(pose.direita, [-0.195, POUSADA + 0.03 + troca * 0.006, 0.36], [0.12, -0.42, 1], [-0.25, 1, 0.35], troca > 0 ? 'pinca' : 'cunha');
    pose.inclinacaoDaCabeca = 0.12 * idaEVolta(tempo, 0.8, 3.2);
  },
};

const beberUmGole: Animacao = {
  duracao: 3.1,
  aplicar(pose, contexto) {
    brindar.aplicar(pose, { ...contexto, alvo: null });
    const gole = suavizar(contexto.tempo, 0.5, 1.2) * (1 - suavizar(contexto.tempo, 2.2, 2.85));
    pose.direita.pulso.set(misturar(COPO_POUSADO[0], -0.105, gole), misturar(COPO_POUSADO[1], 1.135, gole), misturar(COPO_POUSADO[2], 0.245, gole));
    pose.direita.dedos.set(0.3 + gole * 0.55, 0.02 + gole * 0.62, 1 - gole * 0.75);
    pose.direita.dorso.set(-1, 0.05 - gole * 0.1, 0.3 + gole * 0.4);
    pose.giroDoTronco = 0;
    pose.inclinacaoDoTronco = 0.04;
    pose.inclinacaoDaCabeca = -gole * 0.26;
    pose.atencao = 1 - gole * 0.6;
    fazerCara(pose, { piscar: gole * 0.5, abrir: gole * 0.2 });
  },
};

export const ANIMACOES = {
  cumprimentar,
  aplaudir,
  rir,
  chorar,
  baterNaMesa,
  apontar,
  jogarTomate,
  levarTomate,
  brindar,
  passar,
  empurrarFichas,
  empurrarTudo,
  desistir,
  espiar,
  mostrarCartas,
  puxarFichas,
  comemorar,
  lamentar,
  distribuir,
  virarCarta,
  cocarOQueixo,
  ajeitarOChapeu,
  tamborilar,
  mexerNasFichas,
  beberUmGole,
} satisfies Record<string, Animacao>;

export type NomeDaAnimacao = keyof typeof ANIMACOES;
export const MANIAS = ['cocarOQueixo', 'ajeitarOChapeu', 'tamborilar', 'mexerNasFichas', 'beberUmGole'] as const satisfies readonly NomeDaAnimacao[];

// ---------------------------------------------------------------------------
// Mistura entre duas poses
// ---------------------------------------------------------------------------

const CAMPOS_NUMERICOS = [
  'inclinacaoDoTronco',
  'tomboDoTronco',
  'giroDoTronco',
  'subida',
  'inclinacaoDaCabeca',
  'giroDaCabeca',
  'tomboDaCabeca',
  'atencao',
  'chapeuLevantado',
  'choro',
] as const;

/** Leva o corpo e o rosto da pose de destino uma fração do caminho até a pose alvo. */
export function misturarCorpo(destino: Pose, alvo: Pose, fracao: number): void {
  for (const campo of CAMPOS_NUMERICOS) destino[campo] += (alvo[campo] - destino[campo]) * fracao;
  for (const expressao of Object.keys(CALMO) as Expressao[]) destino.rosto[expressao] += (alvo.rosto[expressao] - destino.rosto[expressao]) * fracao;
}
