import { Quaternion, Vector3 } from 'three';
import { SOMBRA_NO_FELTRO } from '../MesaDePoquer';
import { cilindro, esfera, grade, torneado, tubo } from '../desenho/formas';
import type { Peca } from '../desenho/pecas';
import { ALTURA_DA_MESA } from '../disposicao';
import type { Boneco } from './Boneco';
import type { Transformacao } from './bracos';
import { LADOS, REPOUSO, prender, type Junta, type Lado } from './esqueleto';
import type { Pose } from './poses';

/** Onde o copo fica pousado, no espaço do personagem: à direita, um pouco para fora das fichas. */
const COPO_NA_MESA = new Vector3(-0.31, ALTURA_DA_MESA, 0.43);
/** Do pulso até o meio da palma: para a frente e para baixo. */
const PALMA = { avanco: 0.075, descida: 0.044 };

/** Logo acima do feltro. Na beirada da mesa, que é mais alta, a sombra some embaixo do couro. */
const ALTURA_DA_SOMBRA = ALTURA_DA_MESA + 0.0014;
/** A mão que sobe mais do que isto não faz sombra. */
const SOMBRA_ATE = 0.24;

const lugarNaMao = new Vector3();
const paraFrente = new Vector3();
const EIXO_VERTICAL = new Vector3(0, 1, 0);

/** O copo de uísque e o tomate, pousados na mesa ou presos na mão direita, e a sombra que as mãos fazem no feltro. */
export class ObjetosDaMao {
  private readonly centroDaPalma: Vector3;
  private readonly giroDoCopo: Quaternion;

  constructor(
    private readonly boneco: Boneco,
    /** O dealer trabalha sem copo, e nos retratos não há mesa. */
    private readonly tem: { copo: boolean; mesa: boolean },
  ) {
    const { maoD, medio1D, indicador1D, minimo1D } = REPOUSO;
    const dedos = new Vector3().subVectors(medio1D, maoD).normalize();
    const ladoDoPolegar = new Vector3().subVectors(indicador1D, minimo1D);
    ladoDoPolegar.addScaledVector(dedos, -ladoDoPolegar.dot(dedos)).normalize();
    this.centroDaPalma = new Vector3().addScaledVector(dedos, PALMA.avanco).add(new Vector3(0, -PALMA.descida, 0));
    this.giroDoCopo = new Quaternion().setFromUnitVectors(EIXO_VERTICAL, ladoDoPolegar);
  }

  acompanhar(naMao: Pose['naMao'], maos: Readonly<Record<Lado, Transformacao>>): void {
    const { copo, tomate, sombraDoCopo } = this.boneco.ossos;
    const { giro, posicao } = maos.D;
    const estaNaMesa = naMao !== 'copo';
    copo.scale.setScalar(this.tem.copo ? 1 : 0);
    sombraDoCopo.scale.setScalar(this.tem.copo && estaNaMesa ? 1 : 0);
    sombraDoCopo.position.copy(COPO_NA_MESA).setY(ALTURA_DA_SOMBRA);
    if (estaNaMesa) {
      copo.position.copy(COPO_NA_MESA);
      copo.quaternion.identity();
    } else {
      copo.quaternion.copy(giro).multiply(this.giroDoCopo);
      copo.position.set(0, -0.04, 0).applyQuaternion(copo.quaternion);
      copo.position.add(lugarNaMao.copy(this.centroDaPalma).applyQuaternion(giro)).add(posicao);
    }
    tomate.scale.setScalar(naMao === 'tomate' ? 1 : 0);
    tomate.position.copy(this.centroDaPalma).applyQuaternion(giro).add(posicao);
    for (const lado of LADOS) this.sombrearAMao(lado, maos[lado]);
  }

  private sombrearAMao(lado: Lado, { posicao, giro }: Transformacao): void {
    const sombra = this.boneco.ossos[`sombra${lado}`];
    paraFrente.set(0, 0, 1).applyQuaternion(giro);
    lugarNaMao.copy(posicao).addScaledVector(paraFrente, 0.07);
    const altura = lugarNaMao.y - ALTURA_DA_MESA;
    sombra.scale.setScalar(this.tem.mesa ? Math.min(1, Math.max(0, (SOMBRA_ATE - altura) / (SOMBRA_ATE - 0.06))) : 0);
    // Foge um pouco do lampião, que fica no meio da mesa.
    sombra.position.set(lugarNaMao.x, ALTURA_DA_SOMBRA, lugarNaMao.z - 0.012 - altura * 0.2);
    sombra.quaternion.setFromAxisAngle(EIXO_VERTICAL, Math.atan2(paraFrente.x, paraFrente.z));
  }
}

/** Manchas chapadas, cada uma presa ao osso que a leva. */
export function pecasDasSombras(): Peca[] {
  const mancha = (junta: Junta, largura: number, comprimento: number): Peca => ({
    forma: grade(12, 1, true, (volta, raio) => [Math.cos(volta * Math.PI * 2) * raio * largura, 0, Math.sin(volta * Math.PI * 2) * raio * comprimento], [0, -1, 0]),
    cor: SOMBRA_NO_FELTRO,
    brilho: 1,
    traco: 0,
    ossos: prender(junta),
  });
  return [mancha('sombraE', 0.056, 0.086), mancha('sombraD', 0.056, 0.086), { ...mancha('sombraDoCopo', 0.041, 0.044), posicao: [-0.006, 0, -0.012] }];
}

const VIDRO = '#d5ecea';

/** Copo com a base na origem. */
export function pecasDoCopo(): Peca[] {
  const ossos = prender('copo');
  return [
    { forma: cilindro(0.0312, 0.03, 0.014, 10), cor: VIDRO, posicao: [0, 0.007, 0], ossos },
    { forma: cilindro(0.034, 0.0312, 0.036, 10), cor: '#e2892b', posicao: [0, 0.032, 0], ossos },
    { forma: torneado([[0.034, 0.05], [0.0362, 0.082], [0.0326, 0.082], [0.031, 0.05]], 10), cor: VIDRO, ossos },
    { forma: cilindro(0.0318, 0.0318, 0.002, 10), cor: '#f7b956', posicao: [0, 0.0515, 0], traco: 0, ossos },
    { forma: tubo([[-0.012, 0.02, 0.0325], [-0.0135, 0.062, 0.0345]], [0.0034], 3, 1), cor: '#ffffff', traco: 0, brilho: 1, ossos },
  ];
}

export function pecasDoTomate(): Peca[] {
  const ossos = prender('tomate');
  return [
    { forma: esfera(0.042, 9), cor: '#e5321f', escala: [1.06, 0.88, 1.06], ossos },
    ...Array.from({ length: 5 }, (_, indice): Peca => {
      const angulo = (indice / 5) * Math.PI * 2;
      return { forma: tubo([[0, 0.034, 0], [Math.cos(angulo) * 0.02, 0.0385, Math.sin(angulo) * 0.02], [Math.cos(angulo) * 0.033, 0.031, Math.sin(angulo) * 0.033]], [0.0072, 0.0064, 0.001], 3, 2), cor: '#3c8a55', traco: 0, ossos };
    }),
    { forma: tubo([[0, 0.034, 0], [0.003, 0.052, 0]], [0.0046, 0.004], 4, 1), cor: '#2f6e43', traco: 0.6, ossos },
    { forma: esfera(0.0085, 5), cor: '#ff9d86', posicao: [-0.02, 0.018, 0.034], escala: [1, 0.7, 0.4], traco: 0, brilho: 0.6, ossos },
  ];
}
