import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { FichasDePresente } from './Fichas';
import { criarTomate } from './personagem/objetosDaMao';
import { criarBolaDeLuz } from './saloon/montarSaloon';
import { relogio } from './tempo';

const MAXIMO_DE_PARTICULAS = 160;

interface Particula {
  posicao: Vector3;
  velocidade: Vector3;
  gravidade: number;
  nascimento: number;
  duracao: number;
  tamanho: number;
  giro: number;
}

interface Lancamento {
  id: number;
  origem: Vector3;
  destino: Vector3;
  aoAcertar: () => void;
}

interface Presente {
  id: number;
  origem: Vector3;
  destino: Vector3;
  valor: number;
  inicio: number;
}

type Ouvinte = () => void;

/** Tudo o que voa, espirra ou some na poeira. Quem conta o que aconteceu é a cena. */
export class CentralDeEfeitos {
  readonly molho: Particula[] = [];
  readonly moedas: Particula[] = [];
  readonly poeira: Particula[] = [];
  lancamentos: Lancamento[] = [];
  presentes: Presente[] = [];
  private proximoId = 1;
  private readonly ouvintes = new Set<Ouvinte>();

  lancarTomate(origem: Vector3, destino: Vector3, aoAcertar: () => void): void {
    const id = this.proximoId++;
    const concluir = () => {
      this.lancamentos = this.lancamentos.filter((lancamento) => lancamento.id !== id);
      this.avisar();
      this.espirrarMolho(destino);
      aoAcertar();
    };
    this.lancamentos = [...this.lancamentos, { id, origem, destino, aoAcertar: concluir }];
    this.avisar();
  }

  mandarFichas(origem: Vector3, destino: Vector3, valor: number): void {
    const id = this.proximoId++;
    this.presentes = [...this.presentes, { id, origem, destino, valor, inicio: relogio.agora() + 0.3 }];
    this.avisar();
    window.setTimeout(() => {
      this.presentes = this.presentes.filter((presente) => presente.id !== id);
      this.avisar();
    }, 1000);
  }

  /** Punhado de moedas de ouro para quem leva um pote grande. */
  jogarMoedas(ponto: Vector3): void {
    this.criarParticulas(this.moedas, 46, () => ({
      posicao: ponto.clone(),
      velocidade: new Vector3((Math.random() - 0.5) * 1.5, 1.1 + Math.random() * 1.3, (Math.random() - 0.5) * 1.5),
      gravidade: 5.2,
      duracao: 0.75 + Math.random() * 0.45,
      tamanho: 0.8 + Math.random() * 0.4,
    }));
  }

  espirrarMolho(ponto: Vector3): void {
    this.criarParticulas(this.molho, 26, () => ({
      posicao: ponto.clone(),
      velocidade: new Vector3((Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2.2),
      gravidade: 6.5,
      duracao: 0.5 + Math.random() * 0.35,
      tamanho: 0.35 + Math.random() * 0.75,
    }));
  }

  levantarPoeira(ponto: Vector3): void {
    this.criarParticulas(this.poeira, 30, () => ({
      posicao: ponto.clone().add(new Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.4)),
      velocidade: new Vector3((Math.random() - 0.5) * 0.7, 0.1 + Math.random() * 0.4, (Math.random() - 0.5) * 0.7),
      gravidade: -0.08,
      duracao: 0.9 + Math.random() * 0.8,
      tamanho: 0.7 + Math.random() * 0.8,
    }));
  }

  assinar(ouvinte: Ouvinte): () => void {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  }

  private criarParticulas(lista: Particula[], quantidade: number, criar: () => Omit<Particula, 'nascimento' | 'giro'>): void {
    const nascimento = relogio.agora();
    for (let indice = 0; indice < quantidade; indice++) lista.push({ ...criar(), nascimento, giro: Math.random() * 6 });
    lista.splice(0, Math.max(0, lista.length - MAXIMO_DE_PARTICULAS));
  }

  private avisar(): void {
    this.ouvintes.forEach((ouvinte) => ouvinte());
  }
}

export function Efeitos({ central }: { central: CentralDeEfeitos }) {
  const [, redesenhar] = useState(0);
  useEffect(() => central.assinar(() => redesenhar((contagem) => contagem + 1)), [central]);
  const pecas = useMemo(
    () => ({
      gota: new SphereGeometry(0.011, 8, 6),
      molho: new MeshStandardMaterial({ color: '#b5300f', roughness: 0.2 }),
      moeda: new CylinderGeometry(0.012, 0.012, 0.0022, 14),
      ouro: new MeshStandardMaterial({ color: '#d9a23a', metalness: 0.85, roughness: 0.3, emissive: '#5a3a08' }),
    }),
    [],
  );
  return (
    <>
      <Punhado particulas={central.molho} geometria={pecas.gota} material={pecas.molho} />
      <Punhado particulas={central.moedas} geometria={pecas.moeda} material={pecas.ouro} />
      <Poeira particulas={central.poeira} />
      {central.lancamentos.map((lancamento) => (
        <TomateVoando key={lancamento.id} {...lancamento} />
      ))}
      {central.presentes.map(({ id, ...presente }) => (
        <FichasDePresente key={id} {...presente} />
      ))}
    </>
  );
}

function tirarAsQueAcabaram(particulas: Particula[], agora: number): void {
  for (let indice = particulas.length - 1; indice >= 0; indice--) {
    if (agora - particulas[indice]!.nascimento > particulas[indice]!.duracao) particulas.splice(indice, 1);
  }
}

const matriz = new Matrix4();
const posicaoAtual = new Vector3();
const giroAtual = new Quaternion();
const escalaAtual = new Vector3();
const angulos = new Euler();

/** Coisinhas sólidas que caem: gotas de tomate e moedas. */
function Punhado({ particulas, geometria, material }: { particulas: Particula[]; geometria: BufferGeometry; material: Material }) {
  const malhaRef = useRef<InstancedMesh>(null);
  useFrame(() => {
    const malha = malhaRef.current;
    if (!malha) return;
    const agora = relogio.agora();
    tirarAsQueAcabaram(particulas, agora);
    malha.visible = particulas.length > 0;
    malha.count = particulas.length;
    if (!malha.visible) return;
    particulas.forEach(({ posicao, velocidade, gravidade, nascimento, duracao, tamanho, giro }, indice) => {
      const tempo = agora - nascimento;
      const quantoFalta = 1 - tempo / duracao;
      posicaoAtual.copy(posicao).addScaledVector(velocidade, tempo);
      posicaoAtual.y -= (gravidade * tempo * tempo) / 2;
      giroAtual.setFromEuler(angulos.set(giro + tempo * 9, giro * 2 + tempo * 6, giro));
      malha.setMatrixAt(indice, matriz.compose(posicaoAtual, giroAtual, escalaAtual.setScalar(Math.max(0.001, tamanho * Math.min(1, quantoFalta * 4)))));
    });
    malha.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={malhaRef} args={[geometria, material, MAXIMO_DE_PARTICULAS]} visible={false} frustumCulled={false} />;
}

/** Nuvem de poeira: manchas moles que crescem e somem. */
function Poeira({ particulas }: { particulas: Particula[] }) {
  const { geometria, material } = useMemo(criarNuvem, []);
  useFrame(({ size, gl, camera }) => {
    const agora = relogio.agora();
    tirarAsQueAcabaram(particulas, agora);
    geometria.setDrawRange(0, particulas.length);
    if (particulas.length === 0) return;
    // Metros viram pixels do mesmo jeito que na projeção da câmera.
    material.uniforms['escala']!.value = (size.height * gl.getPixelRatio() * camera.projectionMatrix.elements[5]!) / 2;
    const [posicoes, aparencias] = [geometria.getAttribute('position'), geometria.getAttribute('aparencia')];
    particulas.forEach(({ posicao, velocidade, gravidade, nascimento, duracao, tamanho }, indice) => {
      const vida = (agora - nascimento) / duracao;
      const tempo = (1 - Math.exp(-2.2 * vida)) * duracao * 0.6;
      posicoes.setXYZ(indice, posicao.x + velocidade.x * tempo, posicao.y + velocidade.y * tempo - (gravidade * tempo * tempo) / 2, posicao.z + velocidade.z * tempo);
      aparencias.setXY(indice, tamanho * (0.16 + 0.3 * vida), 0.34 * Math.sin(Math.min(1, vida * 1.02) * Math.PI) ** 0.8);
    });
    posicoes.needsUpdate = aparencias.needsUpdate = true;
  });
  return <points geometry={geometria} material={material} frustumCulled={false} />;
}

function criarNuvem(): { geometria: BufferGeometry; material: ShaderMaterial } {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(MAXIMO_DE_PARTICULAS * 3), 3).setUsage(DynamicDrawUsage));
  geometria.setAttribute('aparencia', new BufferAttribute(new Float32Array(MAXIMO_DE_PARTICULAS * 2), 2).setUsage(DynamicDrawUsage));
  const material = new ShaderMaterial({
    uniforms: { mancha: { value: criarBolaDeLuz([[0, 1], [0.4, 0.55], [1, 0]]) }, cor: { value: new Color('#7d6242') }, escala: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec2 aparencia;
      uniform float escala;
      varying float forca;
      void main() {
        vec4 naCamera = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * naCamera;
        gl_PointSize = aparencia.x * escala / -naCamera.z;
        forca = aparencia.y;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D mancha;
      uniform vec3 cor;
      varying float forca;
      void main() {
        gl_FragColor = vec4(cor, texture2D(mancha, gl_PointCoord).a * forca);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  return { geometria, material };
}

const SEGUNDOS_DE_VOO_DO_TOMATE = 0.52;

function TomateVoando({ origem, destino, aoAcertar }: Lancamento) {
  const grupoRef = useRef<Group>(null);
  const tomate = useMemo(criarTomate, []);
  const inicio = useRef(relogio.agora());
  const jaAcertou = useRef(false);

  useFrame(() => {
    if (!grupoRef.current || jaAcertou.current) return;
    const progresso = (relogio.agora() - inicio.current) / SEGUNDOS_DE_VOO_DO_TOMATE;
    if (progresso >= 1) {
      jaAcertou.current = true;
      aoAcertar();
      return;
    }
    grupoRef.current.position.lerpVectors(origem, destino, progresso);
    grupoRef.current.position.y += Math.sin(progresso * Math.PI) * origem.distanceTo(destino) * 0.13;
    grupoRef.current.rotation.set(progresso * 9, progresso * 4, 0);
  });
  return (
    <group ref={grupoRef} position={origem}>
      <primitive object={tomate} />
    </group>
  );
}
