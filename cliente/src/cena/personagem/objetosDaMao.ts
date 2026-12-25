import { DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { ALTURA_DA_MESA } from '../disposicao';
import type { Boneco } from './Boneco';
import type { Transformacao } from './bracos';
import type { Pose } from './poses';

/** Onde o copo fica pousado, no espaço do personagem: à direita, um pouco para fora das fichas. */
const COPO_NA_MESA = new Vector3(-0.31, ALTURA_DA_MESA, 0.43);

/** O copo de uísque e o tomate: pousados na mesa ou presos na mão direita. */
export class ObjetosDaMao {
  readonly grupo = new Group();
  private readonly copo = criarCopo();
  private readonly tomate = criarTomate();
  private readonly centroDaPalma: Vector3;
  private readonly giroDoCopo: Quaternion;

  constructor(boneco: Boneco, temCopo: boolean) {
    const { maoD, medio1D, indicador1D, minimo1D } = boneco.repouso;
    const dedos = new Vector3().subVectors(medio1D, maoD).normalize();
    const ladoDoPolegar = new Vector3().subVectors(indicador1D, minimo1D);
    ladoDoPolegar.addScaledVector(dedos, -ladoDoPolegar.dot(dedos)).normalize();
    // Com a palma para baixo no repouso, ela olha para o lado oposto ao dorso.
    const palma = new Vector3().crossVectors(dedos, ladoDoPolegar);
    if (palma.y > 0) palma.negate();
    this.centroDaPalma = new Vector3().addScaledVector(dedos, 0.088).addScaledVector(palma, 0.044);
    this.giroDoCopo = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), ladoDoPolegar);
    this.copo.visible = temCopo;
    this.tomate.visible = false;
    this.grupo.add(this.copo, this.tomate);
  }

  acompanhar(naMao: Pose['naMao'], mao: Transformacao): void {
    if (naMao === 'copo') {
      this.copo.quaternion.copy(mao.giro).multiply(this.giroDoCopo);
      this.copo.position.set(0, -0.035, 0).applyQuaternion(this.copo.quaternion);
      this.copo.position.add(lugarNaMao.copy(this.centroDaPalma).applyQuaternion(mao.giro)).add(mao.posicao);
    } else {
      this.copo.position.copy(COPO_NA_MESA);
      this.copo.quaternion.identity();
    }
    this.tomate.visible = naMao === 'tomate';
    if (this.tomate.visible) this.tomate.position.copy(this.centroDaPalma).applyQuaternion(mao.giro).add(mao.posicao);
  }
}

const lugarNaMao = new Vector3();

const materialDoVidro = new MeshStandardMaterial({ color: '#dfe6e2', roughness: 0.04, transparent: true, opacity: 0.15, side: DoubleSide, depthWrite: false });
const materialDoUisque = new MeshStandardMaterial({ color: '#7a3c08', roughness: 0.08, transparent: true, opacity: 0.9 });
const vidro = new LatheGeometry([[0, 0], [0.029, 0], [0.0305, 0.004], [0.034, 0.082], [0.0325, 0.082], [0.029, 0.013], [0, 0.011]].map(([raio, altura]) => new Vector2(raio, altura)), 20);
const uisque = new LatheGeometry([[0, 0.0115], [0.0288, 0.0125], [0.0302, 0.037], [0, 0.037]].map(([raio, altura]) => new Vector2(raio, altura)), 20);

function criarCopo(): Group {
  const copo = new Group();
  const corpo = new Mesh(vidro, materialDoVidro);
  corpo.renderOrder = 1;
  const bebida = new Mesh(uisque, materialDoUisque);
  bebida.castShadow = true;
  copo.add(bebida, corpo);
  return copo;
}

const formaDoTomate = new SphereGeometry(0.036, 20, 14);
formaDoTomate.scale(1, 0.84, 1);
const materialDoTomate = new MeshStandardMaterial({ color: '#a3200f', roughness: 0.32 });

export function criarTomate(): Mesh {
  const tomate = new Mesh(formaDoTomate, materialDoTomate);
  tomate.castShadow = true;
  return tomate;
}
