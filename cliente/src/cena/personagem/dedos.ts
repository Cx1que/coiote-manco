import { Quaternion, Vector3, type Bone } from 'three';
import type { Boneco } from './Boneco';
import { DEDOS, type Junta, type Lado } from './esqueleto';

/**
 * Formatos da mão, em graus. Cada dedo tem três dobras, da palma para a ponta; o polegar
 * dobra na direção do mindinho e ainda pode passar para baixo da palma.
 */
const FORMATOS = {
  relaxada: { dedos: [[14, 22, 12], [17, 25, 14], [20, 27, 15], [22, 27, 15]], abertura: 2, polegar: [6, 12, 10], porBaixo: 10 },
  espalmada: { dedos: [[3, 5, 3], [3, 5, 3], [4, 6, 3], [5, 7, 4]], abertura: 4, polegar: [0, 4, 4], porBaixo: 0 },
  aberta: { dedos: [[-4, 3, 2], [-4, 3, 2], [-3, 4, 2], [-2, 5, 3]], abertura: 9, polegar: [-10, 0, 0], porBaixo: 0 },
  punho: { dedos: [[78, 95, 55], [82, 98, 58], [84, 98, 58], [84, 95, 55]], abertura: -1, polegar: [34, 34, 38], porBaixo: 34 },
  apontando: { dedos: [[2, 4, 3], [78, 96, 58], [82, 98, 58], [82, 95, 55]], abertura: 0, polegar: [28, 34, 34], porBaixo: 30 },
  segurando: { dedos: [[38, 46, 26], [42, 48, 28], [46, 50, 30], [50, 52, 30]], abertura: 1, polegar: [4, 16, 18], porBaixo: 48 },
  pinca: { dedos: [[44, 42, 18], [46, 46, 22], [34, 40, 22], [28, 36, 20]], abertura: 1, polegar: [12, 18, 14], porBaixo: 42 },
  cunha: { dedos: [[24, 14, 6], [24, 14, 6], [26, 16, 8], [28, 18, 8]], abertura: 0, polegar: [10, 8, 6], porBaixo: 16 },
} as const satisfies Record<string, FormatoEmGraus>;

interface FormatoEmGraus {
  dedos: readonly (readonly [number, number, number])[];
  abertura: number;
  polegar: readonly [number, number, number];
  porBaixo: number;
}

export type FormatoDaMao = keyof typeof FORMATOS;

const GRAUS = Math.PI / 180;
const VELOCIDADE_DOS_DEDOS = 16;

/** Todas as dobras em uma lista só, para passar de um formato para o outro aos poucos. */
function listarDobras({ dedos, abertura, polegar, porBaixo }: FormatoEmGraus): number[] {
  return [...dedos.flat(), abertura, ...polegar, porBaixo].map((graus) => graus * GRAUS);
}
const DOBRAS = Object.fromEntries(Object.entries(FORMATOS).map(([nome, formato]) => [nome, listarDobras(formato)])) as Record<FormatoDaMao, number[]>;

const giroAuxiliar = new Quaternion();

/** Os dedos de uma mão: descobre os eixos de dobra pela posição dos ossos e gira cada junta. */
export class Dedos {
  private readonly dobras = [...DOBRAS.relaxada];
  private readonly juntas: { osso: Bone; eixoDaDobra: Vector3; eixoDaAbertura: Vector3; abertura: number }[] = [];
  private readonly polegar: { ossos: Bone[]; eixoDaDobra: Vector3; eixoPorBaixo: Vector3 };

  constructor(boneco: Boneco, lado: Lado, eixoDosDedos: Vector3, dorso: Vector3) {
    const lugar = (junta: string) => boneco.repouso[`${junta}${lado}` as Junta];
    const osso = (junta: string) => boneco.ossos[`${junta}${lado}` as Junta];
    const paraOMinimo = new Vector3().subVectors(lugar('minimo1'), lugar('indicador1')).normalize();

    DEDOS.slice(1).forEach((dedo, indice) => {
      for (const parte of [1, 2, 3] as const) {
        const fim = parte < 3 ? lugar(`${dedo}${parte + 1}`) : lugar(`${dedo}3`).clone().multiplyScalar(2).sub(lugar(`${dedo}2`));
        const direcao = new Vector3().subVectors(fim, lugar(`${dedo}${parte}`)).normalize();
        this.juntas.push({
          osso: osso(`${dedo}${parte}`),
          eixoDaDobra: new Vector3().crossVectors(dorso, direcao).normalize(),
          eixoDaAbertura: dorso.clone(),
          // Só a primeira junta abre para os lados, a partir do dedo médio.
          abertura: parte === 1 ? (indice - 1) * Math.sign(new Vector3().crossVectors(dorso, eixoDosDedos).dot(paraOMinimo)) : 0,
        });
      }
    });

    const direcaoDoPolegar = new Vector3().subVectors(lugar('polegar3'), lugar('polegar1')).normalize();
    const viraParaOMinimo = Math.sign(new Vector3().crossVectors(dorso, direcaoDoPolegar).dot(paraOMinimo));
    const desceComGiro = Math.sign(new Vector3().crossVectors(eixoDosDedos, paraOMinimo).dot(dorso));
    this.polegar = {
      ossos: ([1, 2, 3] as const).map((parte) => osso(`polegar${parte}`)),
      eixoDaDobra: dorso.clone().multiplyScalar(viraParaOMinimo),
      eixoPorBaixo: eixoDosDedos.clone().multiplyScalar(desceComGiro),
    };
  }

  mover(formato: FormatoDaMao, segundos: number): void {
    const alvo = DOBRAS[formato];
    const fracao = 1 - Math.exp(-VELOCIDADE_DOS_DEDOS * segundos);
    for (let indice = 0; indice < alvo.length; indice++) this.dobras[indice]! += (alvo[indice]! - this.dobras[indice]!) * fracao;

    const aberturaDosDedos = this.dobras[12]!;
    this.juntas.forEach(({ osso, eixoDaDobra, eixoDaAbertura, abertura }, indice) => {
      osso.quaternion.setFromAxisAngle(eixoDaDobra, this.dobras[indice]!);
      if (abertura) osso.quaternion.premultiply(giroAuxiliar.setFromAxisAngle(eixoDaAbertura, abertura * aberturaDosDedos));
    });
    const { ossos, eixoDaDobra, eixoPorBaixo } = this.polegar;
    ossos.forEach((osso, parte) => osso.quaternion.setFromAxisAngle(eixoDaDobra, this.dobras[13 + parte]!));
    ossos[0]!.quaternion.premultiply(giroAuxiliar.setFromAxisAngle(eixoPorBaixo, this.dobras[16]!));
  }
}
