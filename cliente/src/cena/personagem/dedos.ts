import { Quaternion, Vector3, type Bone } from 'three';
import type { Boneco } from './Boneco';
import { DEDOS, REPOUSO, type Junta, type Lado } from './esqueleto';

/**
 * Formatos da mão, em graus. Cada dedo tem duas dobras, da palma para a ponta; o polegar
 * dobra na direção do mindinho e ainda pode passar para baixo da palma.
 */
const FORMATOS = {
  relaxada: { dedos: [[15, 28], [19, 32], [23, 34]], abertura: 2, polegar: [8, 14], porBaixo: 10 },
  espalmada: { dedos: [[3, 6], [4, 7], [5, 9]], abertura: 5, polegar: [0, 6], porBaixo: 0 },
  aberta: { dedos: [[-4, 4], [-3, 5], [-2, 6]], abertura: 13, polegar: [-14, 0], porBaixo: 0 },
  punho: { dedos: [[80, 112], [84, 116], [84, 112]], abertura: -1, polegar: [42, 46], porBaixo: 36 },
  apontando: { dedos: [[2, 5], [80, 114], [82, 112]], abertura: 0, polegar: [36, 44], porBaixo: 32 },
  segurando: { dedos: [[42, 58], [46, 62], [50, 64]], abertura: 1, polegar: [8, 26], porBaixo: 48 },
  pinca: { dedos: [[46, 50], [42, 52], [30, 44]], abertura: 1, polegar: [18, 24], porBaixo: 42 },
  cunha: { dedos: [[24, 18], [25, 19], [27, 21]], abertura: 0, polegar: [13, 11], porBaixo: 16 },
} as const satisfies Record<string, FormatoEmGraus>;

interface FormatoEmGraus {
  dedos: readonly (readonly [number, number])[];
  abertura: number;
  polegar: readonly [number, number];
  porBaixo: number;
}

export type FormatoDaMao = keyof typeof FORMATOS;

const GRAUS = Math.PI / 180;
const VELOCIDADE_DOS_DEDOS = 16;

/** Todas as dobras em uma lista só, para passar de um formato para o outro aos poucos. */
function listarDobras({ dedos, abertura, polegar, porBaixo }: FormatoEmGraus): number[] {
  return [...dedos.flat(), abertura, ...polegar, porBaixo].map((graus) => graus * GRAUS);
}
/** Onde começa cada parte da lista: primeiro os três dedos, depois a abertura, o polegar e o giro dele. */
const LUGAR_DA_ABERTURA = 6;
const LUGAR_DO_POLEGAR = 7;
const LUGAR_POR_BAIXO = 9;
const DOBRAS = Object.fromEntries(Object.entries(FORMATOS).map(([nome, formato]) => [nome, listarDobras(formato)])) as Record<FormatoDaMao, number[]>;

const giroAuxiliar = new Quaternion();

/** Os dedos de uma mão: descobre os eixos de dobra pela posição dos ossos e gira cada junta. */
export class Dedos {
  private readonly dobras = [...DOBRAS.relaxada];
  private readonly juntas: { osso: Bone; eixoDaDobra: Vector3; eixoDaAbertura: Vector3; abertura: number }[] = [];
  private readonly polegar: { ossos: Bone[]; eixoDaDobra: Vector3; eixoPorBaixo: Vector3 };

  constructor(boneco: Boneco, lado: Lado, eixoDosDedos: Vector3, dorso: Vector3) {
    const lugar = (junta: string) => REPOUSO[`${junta}${lado}` as Junta];
    const osso = (junta: string) => boneco.ossos[`${junta}${lado}` as Junta];
    const paraOMinimo = new Vector3().subVectors(lugar('minimo1'), lugar('indicador1')).normalize();

    DEDOS.slice(1).forEach((dedo, indice) => {
      const direcao = new Vector3().subVectors(lugar(`${dedo}2`), lugar(`${dedo}1`)).normalize();
      for (const parte of [1, 2] as const) {
        this.juntas.push({
          osso: osso(`${dedo}${parte}`),
          eixoDaDobra: new Vector3().crossVectors(dorso, direcao).normalize(),
          eixoDaAbertura: dorso.clone(),
          // Só a primeira junta abre para os lados, a partir do dedo médio.
          abertura: parte === 1 ? (indice - 1) * Math.sign(new Vector3().crossVectors(dorso, eixoDosDedos).dot(paraOMinimo)) : 0,
        });
      }
    });

    const direcaoDoPolegar = new Vector3().subVectors(lugar('polegar2'), lugar('polegar1')).normalize();
    const viraParaOMinimo = Math.sign(new Vector3().crossVectors(dorso, direcaoDoPolegar).dot(paraOMinimo));
    const desceComGiro = Math.sign(new Vector3().crossVectors(eixoDosDedos, paraOMinimo).dot(dorso));
    this.polegar = {
      ossos: ([1, 2] as const).map((parte) => osso(`polegar${parte}`)),
      eixoDaDobra: dorso.clone().multiplyScalar(viraParaOMinimo),
      eixoPorBaixo: eixoDosDedos.clone().multiplyScalar(desceComGiro),
    };
  }

  mover(formato: FormatoDaMao, segundos: number): void {
    const alvo = DOBRAS[formato];
    const fracao = 1 - Math.exp(-VELOCIDADE_DOS_DEDOS * segundos);
    for (let indice = 0; indice < alvo.length; indice++) this.dobras[indice]! += (alvo[indice]! - this.dobras[indice]!) * fracao;

    const aberturaDosDedos = this.dobras[LUGAR_DA_ABERTURA]!;
    this.juntas.forEach(({ osso, eixoDaDobra, eixoDaAbertura, abertura }, indice) => {
      osso.quaternion.setFromAxisAngle(eixoDaDobra, this.dobras[indice]!);
      if (abertura) osso.quaternion.premultiply(giroAuxiliar.setFromAxisAngle(eixoDaAbertura, abertura * aberturaDosDedos));
    });
    const { ossos, eixoDaDobra, eixoPorBaixo } = this.polegar;
    ossos.forEach((osso, parte) => osso.quaternion.setFromAxisAngle(eixoDaDobra, this.dobras[LUGAR_DO_POLEGAR + parte]!));
    ossos[0]!.quaternion.premultiply(giroAuxiliar.setFromAxisAngle(eixoPorBaixo, this.dobras[LUGAR_POR_BAIXO]!));
  }
}
