import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Euler, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { FichasDePresente } from './Fichas';
import { cilindro, esfera } from './desenho/formas';
import { juntarPecas } from './desenho/pecas';
import { criarTinta } from './desenho/tinta';
import { pecasDoTomate } from './personagem/objetosDaMao';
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

/** Quanto do tamanho a partícula mostra em cada momento da vida, de 0 a 1. */
type Crescimento = (vida: number) => number;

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
    this.criarParticulas(this.poeira, 18, () => ({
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
      tinta: criarTinta(),
      gota: juntarPecas([{ forma: esfera(0.014, 6), cor: '#e8432a', traco: 0.6 }]),
      moeda: juntarPecas([{ forma: cilindro(0.017, 0.017, 0.005, 9), cor: '#f4c542', traco: 0.6 }]),
      nuvem: juntarPecas([{ forma: esfera(0.1, 8), cor: '#ecd2a4', brilho: 0.25 }]),
    }),
    [],
  );
  return (
    <>
      <Punhado particulas={central.molho} geometria={pecas.gota} material={pecas.tinta} crescimento={encolherNoFim} />
      <Punhado particulas={central.moedas} geometria={pecas.moeda} material={pecas.tinta} crescimento={encolherNoFim} />
      <Punhado particulas={central.poeira} geometria={pecas.nuvem} material={pecas.tinta} crescimento={incharESumir} />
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

const encolherNoFim: Crescimento = (vida) => Math.min(1, (1 - vida) * 4);
/** Bolota de poeira de desenho animado: incha depressa e murcha devagar. */
const incharESumir: Crescimento = (vida) => Math.min(1, vida * 5) * (1 - vida) ** 0.7;

interface PropriedadesDoPunhado {
  particulas: Particula[];
  geometria: BufferGeometry;
  material: Material;
  crescimento: Crescimento;
}

/** Coisinhas que voam: gotas de tomate, moedas e bolotas de poeira. */
function Punhado({ particulas, geometria, material, crescimento }: PropriedadesDoPunhado) {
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
      posicaoAtual.copy(posicao).addScaledVector(velocidade, tempo);
      posicaoAtual.y -= (gravidade * tempo * tempo) / 2;
      giroAtual.setFromEuler(angulos.set(giro + tempo * 9, giro * 2 + tempo * 6, giro));
      malha.setMatrixAt(indice, matriz.compose(posicaoAtual, giroAtual, escalaAtual.setScalar(Math.max(0.001, tamanho * crescimento(tempo / duracao)))));
    });
    malha.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={malhaRef} args={[geometria, material, MAXIMO_DE_PARTICULAS]} visible={false} frustumCulled={false} />;
}

const SEGUNDOS_DE_VOO_DO_TOMATE = 0.52;

function TomateVoando({ origem, destino, aoAcertar }: Lancamento) {
  const grupoRef = useRef<Group>(null);
  const tomate = useMemo(() => new Mesh(juntarPecas(pecasDoTomate()), criarTinta()), []);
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
