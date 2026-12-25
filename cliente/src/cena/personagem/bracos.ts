import { Matrix4, Quaternion, Vector3, type Bone } from 'three';
import type { Boneco } from './Boneco';
import { Dedos, type FormatoDaMao } from './dedos';
import type { Junta, Lado } from './esqueleto';

/** Posição e giro de um osso no espaço do personagem. */
export interface Transformacao {
  posicao: Vector3;
  giro: Quaternion;
}

const base = new Matrix4();
const eixoX = new Vector3();
const eixoZ = new Vector3();

/** Giro que leva o eixo y para a direção dada e o eixo x para o mais perto possível da referência. */
function giroDaBase(destino: Quaternion, direcao: Vector3, referencia: Vector3): Quaternion {
  eixoX.copy(referencia).addScaledVector(direcao, -referencia.dot(direcao)).normalize();
  eixoZ.crossVectors(eixoX, direcao);
  return destino.setFromRotationMatrix(base.makeBasis(eixoX, direcao, eixoZ));
}

const IDENTIDADE = new Quaternion();

/** Separa de um giro a parte que torce em volta do eixo. */
function torcaoEmVolta(destino: Quaternion, giro: Quaternion, eixo: Vector3): Quaternion {
  const projecao = giro.x * eixo.x + giro.y * eixo.y + giro.z * eixo.z;
  destino.set(eixo.x * projecao, eixo.y * projecao, eixo.z * projecao, giro.w);
  return destino.lengthSq() < 1e-8 ? destino.identity() : destino.normalize();
}

const ombro = new Vector3();
const direcaoAteAMao = new Vector3();
const paraOndeOCotoveloDobra = new Vector3();
const cotovelo = new Vector3();
const pulsoAlcancado = new Vector3();
const direcaoDoBraco = new Vector3();
const direcaoDoAntebraco = new Vector3();
const planoDaDobra = new Vector3();
const giroDaClavicula = new Quaternion();
const giroDoBraco = new Quaternion();
const giroDoAntebraco = new Quaternion();
const giroDaMao = new Quaternion();
const giroLocal = new Quaternion();
const torcao = new Quaternion();
const auxiliar = new Quaternion();
const giroAuxiliar = new Quaternion();

const PARA_CIMA = new Vector3(0, 1, 0);

/**
 * Um braço inteiro: dado onde o pulso precisa chegar e como a mão fica, descobre o cotovelo
 * e reparte a torção pelo antebraço, como em um braço de verdade.
 */
export class Braco {
  private readonly dedos: Dedos;
  private readonly comprimentoDoBraco: number;
  private readonly comprimentoDoAntebraco: number;
  /** Direções no repouso, que é quando nenhum osso está girado. */
  private readonly repouso: { braco: Vector3; antebraco: Vector3; dedos: Vector3; dorso: Vector3; baseDoBraco: Quaternion; baseDoAntebraco: Quaternion; baseDaMao: Quaternion };
  private readonly sinal: number;

  constructor(
    private readonly boneco: Boneco,
    private readonly lado: Lado,
  ) {
    const lugar = (junta: string) => boneco.repouso[`${junta}${lado}` as Junta];
    const direcao = (de: string, ate: string) => new Vector3().subVectors(lugar(ate), lugar(de));
    const braco = direcao('braco', 'antebraco');
    const antebraco = direcao('antebraco', 'mao');
    this.comprimentoDoBraco = braco.length();
    this.comprimentoDoAntebraco = antebraco.length();
    braco.normalize();
    antebraco.normalize();
    const dobra = new Vector3().crossVectors(braco, antebraco).normalize();
    const dedos = direcao('mao', 'medio1').normalize();
    const dorso = new Vector3().crossVectors(direcao('mao', 'indicador1'), direcao('mao', 'minimo1'));
    if (dorso.dot(PARA_CIMA) < 0) dorso.negate();
    dorso.addScaledVector(dedos, -dorso.dot(dedos)).normalize();
    this.repouso = {
      braco,
      antebraco,
      dedos,
      dorso,
      baseDoBraco: giroDaBase(new Quaternion(), braco, dobra).invert(),
      baseDoAntebraco: giroDaBase(new Quaternion(), antebraco, dobra).invert(),
      baseDaMao: giroDaBase(new Quaternion(), dedos, dorso).invert(),
    };
    this.sinal = lado === 'E' ? 1 : -1;
    this.dedos = new Dedos(boneco, lado, dedos, dorso);
  }

  private osso(junta: 'clavicula' | 'braco' | 'bracoTorcao' | 'antebraco' | 'antebracoTorcao' | 'mao'): Bone {
    return this.boneco.ossos[`${junta}${this.lado}`];
  }

  /** `peito` já deve estar no lugar. Devolve onde a mão ficou, para pendurar o que ela segura. */
  mover(peito: Transformacao, pulso: Vector3, paraOndeOsDedosApontam: Vector3, dorso: Vector3, formato: FormatoDaMao, segundos: number, mao: Transformacao): void {
    const { repouso } = this;
    this.moverClavicula(peito, pulso);
    ombro.copy(this.osso('braco').position).applyQuaternion(giroDaClavicula);
    ombro.add(eixoX.copy(this.osso('clavicula').position).applyQuaternion(peito.giro)).add(peito.posicao);

    // Lei dos cossenos: quanto o cotovelo sai da linha reta entre o ombro e a mão.
    const { comprimentoDoBraco: a, comprimentoDoAntebraco: b } = this;
    direcaoAteAMao.subVectors(pulso, ombro);
    const distancia = Math.min((a + b) * 0.997, Math.max(0.1, direcaoAteAMao.length()));
    direcaoAteAMao.normalize();
    const cosseno = Math.min(1, Math.max(-1, (a ** 2 + distancia ** 2 - b ** 2) / (2 * a * distancia)));
    const seno = Math.sqrt(1 - cosseno ** 2);

    // O cotovelo cai para baixo e para fora; com a mão no alto, abre mais para o lado.
    const altura = Math.max(0, pulso.y - ombro.y);
    paraOndeOCotoveloDobra.set(this.sinal * (0.55 + altura * 2.2), -1, -0.3 - altura * 0.6);
    paraOndeOCotoveloDobra.addScaledVector(direcaoAteAMao, -paraOndeOCotoveloDobra.dot(direcaoAteAMao)).normalize();
    cotovelo.copy(ombro).addScaledVector(direcaoAteAMao, a * cosseno).addScaledVector(paraOndeOCotoveloDobra, a * seno);
    pulsoAlcancado.copy(ombro).addScaledVector(direcaoAteAMao, distancia);

    direcaoDoBraco.subVectors(cotovelo, ombro).normalize();
    direcaoDoAntebraco.subVectors(pulsoAlcancado, cotovelo).normalize();
    planoDaDobra.crossVectors(paraOndeOCotoveloDobra, direcaoAteAMao).normalize();

    giroDaBase(giroDoBraco, direcaoDoBraco, planoDaDobra).multiply(repouso.baseDoBraco);
    giroDaBase(giroDoAntebraco, direcaoDoAntebraco, planoDaDobra).multiply(repouso.baseDoAntebraco);
    direcaoAteAMao.copy(paraOndeOsDedosApontam).normalize();
    giroDaBase(giroDaMao, direcaoAteAMao, dorso).multiply(repouso.baseDaMao);

    // O ombro torce só um pouco; o resto da torção acontece no meio do braço.
    giroLocal.copy(giroDaClavicula).invert().multiply(giroDoBraco);
    torcaoEmVolta(torcao, giroLocal, repouso.braco);
    const semTorcao = auxiliar.copy(torcao).invert().premultiply(giroLocal);
    this.osso('braco').quaternion.copy(semTorcao).multiply(giroAuxiliar.copy(IDENTIDADE).slerp(torcao, 0.35));
    this.osso('bracoTorcao').quaternion.copy(this.osso('braco').quaternion).invert().multiply(giroLocal);

    const giroDoOssoDoBraco = giroAuxiliar.copy(giroDaClavicula).multiply(this.osso('braco').quaternion);
    this.osso('antebraco').quaternion.copy(giroDoOssoDoBraco).invert().multiply(giroDoAntebraco);
    this.osso('mao').quaternion.copy(giroDoAntebraco).invert().multiply(giroDaMao);
    torcaoEmVolta(torcao, this.osso('mao').quaternion, repouso.antebraco);
    this.osso('antebracoTorcao').quaternion.copy(IDENTIDADE).slerp(torcao, 0.55);

    this.dedos.mover(formato, segundos);
    mao.posicao.copy(pulsoAlcancado);
    mao.giro.copy(giroDaMao);
  }

  /** Mão levantada puxa o ombro junto. */
  private moverClavicula(peito: Transformacao, pulso: Vector3): void {
    const lugarDoOmbro = this.boneco.repouso[`braco${this.lado}`];
    const subida = Math.min(1, Math.max(0, (pulso.y - lugarDoOmbro.y + 0.12) / 0.5));
    const avanco = Math.min(1, Math.max(0, (pulso.z - 0.42) / 0.25));
    auxiliar.setFromAxisAngle(eixoX.set(0, 0, 1), this.sinal * subida * 0.3);
    giroLocal.setFromAxisAngle(eixoX.set(0, 1, 0), -this.sinal * avanco * 0.22);
    this.osso('clavicula').quaternion.multiplyQuaternions(auxiliar, giroLocal);
    giroDaClavicula.copy(peito.giro).multiply(this.osso('clavicula').quaternion);
  }
}
