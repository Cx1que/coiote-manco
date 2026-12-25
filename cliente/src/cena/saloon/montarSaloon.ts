import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { carregarMoveis, fogo } from '../moveis';
import { carregarTextura } from '../recursos/recursos';

interface MetaDoSaloon {
  /** Centro e tamanho de cada chama. */
  lampadas: [x: number, y: number, z: number, tamanho: number][];
}

export interface Saloon {
  grupo: Group;
  atualizar: (segundos: number) => void;
}

/** O saloon inteiro, com a luz já calculada, a rua lá fora e a poeira no ar. */
export async function montarSaloon(): Promise<Saloon> {
  const [{ malhas, meta }, imagemDaRua] = await Promise.all([carregarMoveis<MetaDoSaloon>('salao/salao.bin'), carregarTextura('salao/rua-cor.webp')]);
  const grupo = new Group();
  const poeira = criarPoeira();
  for (const malha of malhas) malha.matrixAutoUpdate = false;
  grupo.add(...malhas, criarRua(imagemDaRua), criarHalos(meta.lampadas), poeira);
  return {
    grupo,
    atualizar: (segundos) => {
      fogo.tempo.value = segundos;
      fogo.chama.value = 1 + 0.035 * Math.sin(segundos * 7.1) * Math.sin(segundos * 2.3 + 1) + 0.02 * Math.sin(segundos * 13.7);
      poeira.rotation.y = segundos * 0.012;
      poeira.position.y = Math.sin(segundos * 0.13) * 0.06;
    },
  };
}

/** O que os rostos e os metais da mesa refletem: o próprio saloon, visto do centro da mesa. */
export function fotografarAmbiente(maquina: WebGLRenderer, saloon: Saloon): Texture {
  const cena = new Scene();
  const dono = saloon.grupo.parent;
  cena.add(saloon.grupo);
  const gerador = new PMREMGenerator(maquina);
  const ambiente = gerador.fromScene(cena, 0.01, 0.1, 30, { position: new Vector3(0, 1.3, 0) }).texture;
  gerador.dispose();
  if (dono) dono.add(saloon.grupo);
  else cena.remove(saloon.grupo);
  return ambiente;
}

function criarRua(imagem: Texture): Mesh {
  const rua = new Mesh(new PlaneGeometry(26, 9.75), new MeshBasicMaterial({ map: imagem }));
  rua.position.set(-13.5, 4.0, 0.6);
  rua.rotation.y = Math.PI / 2;
  return rua;
}

/** Clarão em volta de cada chama, como em uma foto antiga. */
function criarHalos(lampadas: MetaDoSaloon['lampadas']): Points {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(lampadas.flatMap(([x, y, z]) => [x, y, z])), 3));
  const material = new PointsMaterial({
    map: criarBolaDeLuz([[0, 0.5], [0.12, 0.3], [0.35, 0.09], [1, 0]]),
    color: new Color('#ff9a4a'),
    size: 0.62,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  return new Points(geometria, material);
}

function criarPoeira(): Points {
  const quantidade = 260;
  const posicoes = new Float32Array(quantidade * 3);
  for (let grao = 0; grao < quantidade; grao++) {
    const angulo = grao * 2.399;
    const raio = 0.25 + 2.1 * Math.sqrt(((grao * 37) % quantidade) / quantidade);
    posicoes.set([Math.cos(angulo) * raio, 0.9 + 1.5 * (((grao * 61) % quantidade) / quantidade), Math.sin(angulo) * raio], grao * 3);
  }
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(posicoes, 3));
  const material = new PointsMaterial({
    map: criarBolaDeLuz([[0, 1], [0.5, 0.4], [1, 0]]),
    color: new Color('#ffca8a'),
    size: 0.0085,
    transparent: true,
    opacity: 0.42,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  return new Points(geometria, material);
}

export function criarBolaDeLuz(degraus: [distancia: number, forca: number][]): CanvasTexture {
  const lado = 64;
  const desenho = Object.assign(document.createElement('canvas'), { width: lado, height: lado });
  const pincel = desenho.getContext('2d')!;
  const luz = pincel.createRadialGradient(lado / 2, lado / 2, 0, lado / 2, lado / 2, lado / 2);
  for (const [distancia, forca] of degraus) luz.addColorStop(distancia, `rgba(255, 255, 255, ${forca})`);
  pincel.fillStyle = luz;
  pincel.fillRect(0, 0, lado, lado);
  return new CanvasTexture(desenho);
}
