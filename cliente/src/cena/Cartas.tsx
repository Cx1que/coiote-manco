import type { CartaNaMesa, MesaPublica } from '@coiote/compartilhado';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BufferGeometry,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SOMBRA_NO_FELTRO } from './MesaDePoquer';
import { juntarPecas, prepararParaImagem } from './desenho/pecas';
import { criarTinta } from './desenho/tinta';
import {
  COMPRIMENTO_DA_CARTA,
  LARGURA_DA_CARTA,
  LUGAR_DO_BARALHO,
  LUGAR_DO_DESCARTE,
  RAIO_DAS_CARTAS,
  anguloDaCadeira,
  giroViradoPara,
  pontoNaMesa,
} from './disposicao';
import { recorteDaCarta, recorteDoBotao, type Recorte } from './folhaDoBaralho';
import { carregarTextura } from './recursos/recursos';
import { relogio, suavizar } from './tempo';
import { usePronto } from './usePronto';

const ESPESSURA = 0.0011;
const SEGUNDOS_DE_VOO = 0.44;

const ESCALA_DAS_COMUNITARIAS = 1.38;
const ESPACO_ENTRE_COMUNITARIAS = LARGURA_DA_CARTA * ESCALA_DAS_COMUNITARIAS * 1.07;
/** As minhas cartas ficam maiores e levantadas para mim, como quem espia sem tirar da mesa. */
const ESCALA_DAS_MINHAS = 1.18;
const RAIO_DAS_MINHAS = 0.478;
const INCLINACAO_DAS_MINHAS = 0.5;

interface CartaPosicionada {
  carta: CartaNaMesa;
  posicao: Vector3;
  giro: number;
  inclinacao: number;
  escala: number;
  virada: boolean;
}

export function CartasNaMesa({ mesa, meuId, assentoDeQuemVe }: { mesa: MesaPublica; meuId: string | null; assentoDeQuemVe: number }) {
  const cartasAtuais = useMemo(() => posicionarCartas(mesa, meuId, assentoDeQuemVe), [mesa, meuId, assentoDeQuemVe]);
  const cartasVisiveis = useCartasComSaida(cartasAtuais);
  const folha = usePronto(useCallback(() => carregarTextura('baralho.webp'), []));
  if (!folha) return null;
  return (
    <>
      <CartasEmVoo cartas={cartasVisiveis} folha={folha} />
      {mesa.assentoDoBotao !== null && <BotaoDoDealer assento={mesa.assentoDoBotao} folha={folha} />}
    </>
  );
}

function posicionarCartas(mesa: MesaPublica, meuId: string | null, assentoDeQuemVe: number): CartaPosicionada[] {
  const cartasDosJogadores = mesa.jogadores.flatMap((jogador) => {
    const angulo = anguloDaCadeira(jogador.assento);
    const saoMinhas = jogador.id === meuId;
    return jogador.cartas.map((carta, indice): CartaPosicionada => {
      const lado = indice === 0 ? -1 : 1;
      const escala = saoMinhas ? ESCALA_DAS_MINHAS : 1;
      const altura = saoMinhas ? Math.sin(INCLINACAO_DAS_MINHAS) * (COMPRIMENTO_DA_CARTA / 2) * escala + 0.002 : 0.0025 + indice * 0.0016;
      return {
        carta,
        posicao: pontoNaMesa(angulo, saoMinhas ? RAIO_DAS_MINHAS : RAIO_DAS_CARTAS, lado * LARGURA_DA_CARTA * 0.53 * escala, altura),
        giro: giroViradoPara(angulo) + (saoMinhas ? -lado * 0.05 : desalinharUmPouco(carta.id)),
        inclinacao: saoMinhas ? INCLINACAO_DAS_MINHAS : 0,
        escala,
        // Só as minhas cartas chegam com a face; as dos outros ficam de costas até o fim da mão.
        virada: carta.face === null,
      };
    });
  });

  // As comunitárias ficam viradas para quem está olhando, qualquer que seja a cadeira.
  const anguloDeQuemVe = anguloDaCadeira(assentoDeQuemVe);
  const comunitarias = mesa.comunitarias.map(
    ({ id, naipe, valor }, indice): CartaPosicionada => ({
      carta: { id, face: { naipe, valor } },
      posicao: pontoNaMesa(anguloDeQuemVe, 0, (indice - 2) * ESPACO_ENTRE_COMUNITARIAS, 0.0025),
      giro: giroViradoPara(anguloDeQuemVe) + desalinharUmPouco(id) * 0.4,
      inclinacao: 0,
      escala: ESCALA_DAS_COMUNITARIAS,
      virada: false,
    }),
  );
  return [...cartasDosJogadores, ...comunitarias];
}

/** Ninguém solta uma carta perfeitamente reta na mesa. */
function desalinharUmPouco(cartaId: string): number {
  const numero = Number(cartaId.split('-').pop() ?? 0);
  return Math.sin(numero * 12.9) * 0.07;
}

const MILISSEGUNDOS_ATE_SUMIR = 750;

/**
 * Mantém por um instante as cartas recolhidas, já com destino no descarte. A troca acontece
 * durante a própria renderização para cada carta continuar sendo a mesma peça e sair voando
 * de onde estava.
 */
function useCartasComSaida(cartasAtuais: CartaPosicionada[]): CartaPosicionada[] {
  const [registro, setRegistro] = useState({ atuais: cartasAtuais, saindo: [] as CartaPosicionada[] });
  if (registro.atuais !== cartasAtuais) {
    const idsAtuais = new Set(cartasAtuais.map(({ carta }) => carta.id));
    const recolhidas = registro.atuais.filter(({ carta }) => !idsAtuais.has(carta.id)).map(levarAoDescarte);
    setRegistro({ atuais: cartasAtuais, saindo: recolhidas.length > 0 ? recolhidas : registro.saindo });
  }
  const { saindo } = registro;
  useEffect(() => {
    if (saindo.length === 0) return;
    const espera = window.setTimeout(() => setRegistro((anterior) => ({ ...anterior, saindo: [] })), MILISSEGUNDOS_ATE_SUMIR);
    return () => window.clearTimeout(espera);
  }, [saindo]);
  return [...registro.atuais, ...saindo];
}

function levarAoDescarte(cartaRecolhida: CartaPosicionada, indice: number): CartaPosicionada {
  const posicao = LUGAR_DO_DESCARTE.clone();
  posicao.y += 0.002 + indice * 0.0013;
  return { ...cartaRecolhida, posicao, giro: 0.3 + indice * 0.2, inclinacao: 0, escala: 1, virada: true };
}

// ---------------------------------------------------------------------------
// Movimento
// ---------------------------------------------------------------------------

const ALTURA_DO_BARALHO = 0.0185;
/** Todas as cartas de uma mão: duas por pessoa, cinco no meio e a sobra das que estão sendo recolhidas. */
const MAXIMO_DE_CARTAS = 34;

interface Pose {
  posicao: Vector3;
  giro: number;
  inclinacao: number;
  escala: number;
  virada: number;
}

const poseNoBaralho = (): Pose => ({ posicao: LUGAR_DO_BARALHO.clone().setY(LUGAR_DO_BARALHO.y + ALTURA_DO_BARALHO), giro: -0.35, inclinacao: 0, escala: 1, virada: 1 });
const copiarPose = (pose: Pose): Pose => ({ ...pose, posicao: pose.posicao.clone() });

/** Uma carta indo de um lugar para outro. Cada mudança de destino começa um voo novo. */
class Voo {
  readonly atual = poseNoBaralho();
  private saida = poseNoBaralho();
  private inicio = relogio.agora();
  destino: CartaPosicionada;

  constructor(destino: CartaPosicionada) {
    this.destino = destino;
  }

  irPara(destino: CartaPosicionada): void {
    const anterior = this.destino;
    this.destino = destino;
    const continuaNoLugar =
      anterior.posicao.x === destino.posicao.x &&
      anterior.posicao.z === destino.posicao.z &&
      anterior.giro === destino.giro &&
      anterior.inclinacao === destino.inclinacao &&
      anterior.escala === destino.escala &&
      anterior.virada === destino.virada;
    if (continuaNoLugar) return;
    this.saida = copiarPose(this.atual);
    this.inicio = relogio.agora();
  }

  /** Devolve quanto a carta está acima do lugar dela, por estar voando. */
  avancar(): number {
    const { atual, saida, destino } = this;
    const progresso = suavizar(relogio.agora() - this.inicio, 0, SEGUNDOS_DE_VOO);
    const entre = (inicio: number, fim: number) => inicio + (fim - inicio) * progresso;
    const virada = destino.virada ? 1 : 0;
    const distancia = saida.posicao.distanceTo(destino.posicao);
    atual.posicao.lerpVectors(saida.posicao, destino.posicao, progresso);
    atual.giro = entre(saida.giro, destino.giro);
    atual.inclinacao = entre(saida.inclinacao, destino.inclinacao);
    atual.escala = entre(saida.escala, destino.escala);
    atual.virada = entre(saida.virada, virada);
    return Math.sin(progresso * Math.PI) * (distancia * 0.05 + Math.abs(saida.virada - virada) * 0.075);
  }
}

const eixoVertical = new Vector3(0, 1, 0);
const giroDaCarta = new Quaternion();
const viradaDaCarta = new Quaternion();
const angulos = new Euler();
const lugar = new Vector3();
const tamanho = new Vector3();
const matriz = new Matrix4();
const ALTURA_DA_SOMBRA = 0.0011;

/** Todas as cartas saem em um desenho só, e as sombras delas em outro. */
function CartasEmVoo({ cartas, folha }: { cartas: readonly CartaPosicionada[]; folha: Texture }) {
  const voos = useRef(new Map<string, Voo>());
  const { baralho, sombras, faces } = useMemo(() => criarCartas(folha), [folha]);
  useEffect(
    () => () => {
      baralho.dispose();
      sombras.dispose();
    },
    [baralho, sombras],
  );

  useLayoutEffect(() => {
    const naMesa = new Set(cartas.map(({ carta }) => carta.id));
    for (const id of voos.current.keys()) if (!naMesa.has(id)) voos.current.delete(id);
    for (const destino of cartas.slice(0, MAXIMO_DE_CARTAS)) {
      const voo = voos.current.get(destino.carta.id);
      if (voo) voo.irPara(destino);
      else voos.current.set(destino.carta.id, new Voo(destino));
    }
  }, [cartas]);

  useFrame(() => {
    let indice = 0;
    for (const voo of voos.current.values()) {
      const alturaDoVoo = voo.avancar();
      const { posicao, giro, inclinacao, escala, virada } = voo.atual;
      const { esquerda, base, largura, altura } = recorteDaCarta(voo.destino.carta.face);
      faces.setXYZW(indice, esquerda, base, largura, altura);
      giroDaCarta.setFromAxisAngle(eixoVertical, giro);
      viradaDaCarta.setFromEuler(angulos.set(inclinacao, 0, virada * Math.PI)).premultiply(giroDaCarta);
      lugar.copy(posicao).setY(posicao.y + alturaDoVoo);
      baralho.setMatrixAt(indice, matriz.compose(lugar, viradaDaCarta, tamanho.setScalar(escala)));

      // A sombra fica no feltro, foge do lampião e encolhe quando a carta está de lado.
      const subida = Math.max(0, lugar.y - LUGAR_DO_BARALHO.y);
      const afastamento = 1 + subida * 0.22 + 0.008;
      lugar.set(posicao.x * afastamento, LUGAR_DO_BARALHO.y + ALTURA_DA_SOMBRA + indice * 0.00002, posicao.z * afastamento);
      const deLado = Math.max(0.12, Math.abs(Math.cos(virada * Math.PI)));
      sombras.setMatrixAt(indice, matriz.compose(lugar, giroDaCarta, tamanho.set(escala * deLado * 1.04, 1, escala * Math.cos(inclinacao) * 1.04)));
      indice++;
    }
    baralho.count = sombras.count = indice;
    baralho.instanceMatrix.needsUpdate = sombras.instanceMatrix.needsUpdate = faces.needsUpdate = true;
  });
  return (
    <>
      <primitive object={sombras} />
      <primitive object={baralho} />
    </>
  );
}

const RAIO_DO_BOTAO = 0.026;

/** O botão anda uma cadeira por mão. */
function BotaoDoDealer({ assento, folha }: { assento: number; folha: Texture }) {
  const grupoRef = useRef<Group>(null);
  const botao = useMemo(() => {
    const malha = new Mesh(criarBotao(), criarTinta({ imagem: folha }));
    malha.add(new Mesh(juntarPecas([{ forma: criarCirculo(RAIO_DO_BOTAO * 1.14).translate(0.002, 0.001, 0.004), cor: SOMBRA_NO_FELTRO, traco: 0, brilho: 1 }]), criarTinta()));
    return malha;
  }, [folha]);
  const destino = useMemo(() => pontoNaMesa(anguloDaCadeira(assento), 0.42, -0.15, 0), [assento]);
  const giro = giroViradoPara(anguloDaCadeira(assento));
  useFrame((_, segundos) => {
    if (!grupoRef.current) return;
    grupoRef.current.position.lerp(destino, 1 - Math.exp(-6 * Math.min(segundos, 0.1)));
  });
  return (
    <group ref={grupoRef} position={destino} rotation-y={giro}>
      <primitive object={botao} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Geometria e material
// ---------------------------------------------------------------------------

function criarCartas(folha: Texture): { baralho: InstancedMesh; sombras: InstancedMesh; faces: InstancedBufferAttribute } {
  const carta = prepararParaImagem(mergeGeometries([criarLado(ESPESSURA), criarLado(-ESPESSURA)]));
  const faces = new InstancedBufferAttribute(new Float32Array(MAXIMO_DE_CARTAS * 4), 4);
  faces.setUsage(DynamicDrawUsage);
  carta.setAttribute('recorteDaFace', faces);
  const { esquerda, base, largura, altura } = recorteDaCarta(null);
  const baralho = new InstancedMesh(carta, criarTinta({ imagem: folha, recortes: { verso: [esquerda, base, largura, altura] } }), MAXIMO_DE_CARTAS);
  const sombras = new InstancedMesh(juntarPecas([{ forma: criarLado(ESPESSURA), cor: SOMBRA_NO_FELTRO, traco: 0, brilho: 1 }]), criarTinta(), MAXIMO_DE_CARTAS);
  for (const malha of [baralho, sombras]) {
    malha.instanceMatrix.setUsage(DynamicDrawUsage);
    malha.frustumCulled = false;
    malha.count = 0;
  }
  return { baralho, sombras, faces };
}

function contornoDaCarta(): Shape {
  const x = LARGURA_DA_CARTA / 2;
  const y = COMPRIMENTO_DA_CARTA / 2;
  const raio = 0.0065;
  const contorno = new Shape();
  contorno.moveTo(-x + raio, -y);
  contorno.lineTo(x - raio, -y);
  contorno.absarc(x - raio, -y + raio, raio, -Math.PI / 2, 0, false);
  contorno.lineTo(x, y - raio);
  contorno.absarc(x - raio, y - raio, raio, 0, Math.PI / 2, false);
  contorno.lineTo(-x + raio, y);
  contorno.absarc(-x + raio, y - raio, raio, Math.PI / 2, Math.PI, false);
  contorno.lineTo(-x, -y + raio);
  contorno.absarc(-x + raio, -y + raio, raio, Math.PI, Math.PI * 1.5, false);
  return contorno;
}

/** Um lado da carta deitada: altura positiva para o de cima, negativa para o de baixo. */
function criarLado(alturaDoLado: number): BufferGeometry {
  const lado = new ShapeGeometry(contornoDaCarta(), 3);
  const posicoes = lado.getAttribute('position');
  const uv = lado.getAttribute('uv');
  for (let vertice = 0; vertice < posicoes.count; vertice++) {
    uv.setXY(vertice, posicoes.getX(vertice) / LARGURA_DA_CARTA + 0.5, posicoes.getY(vertice) / COMPRIMENTO_DA_CARTA + 0.5);
  }
  lado.rotateX(-Math.PI / 2);
  if (alturaDoLado < 0) lado.rotateZ(Math.PI);
  return lado.translate(0, alturaDoLado / 2, 0);
}

function criarCirculo(raio: number): BufferGeometry {
  const gomos = 14;
  const contorno = new Shape();
  contorno.absarc(0, 0, raio, 0, Math.PI * 2, false);
  return new ShapeGeometry(contorno, gomos).rotateX(-Math.PI / 2);
}

function criarBotao(): BufferGeometry {
  const recorte: Recorte = recorteDoBotao();
  const centro = [recorte.esquerda + recorte.largura / 2, recorte.base + recorte.altura / 2] as const;
  // Na folha, a peça ocupa a largura da casa; na vertical, a mesma medida é uma fração menor.
  const raioNaFolha = [recorte.largura * 0.47, recorte.altura * 0.47 * (LARGURA_DA_CARTA / COMPRIMENTO_DA_CARTA)] as const;
  const perfil = [[0, 0.0095], [0.92, 0.0095], [1, 0.007], [1, 0]] as const;
  const gomos = 18;
  const posicoes: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (const [raio, y] of perfil) {
    for (let gomo = 0; gomo <= gomos; gomo++) {
      const angulo = (gomo / gomos) * Math.PI * 2;
      posicoes.push(Math.sin(angulo) * raio * RAIO_DO_BOTAO, y, Math.cos(angulo) * raio * RAIO_DO_BOTAO);
      uv.push(centro[0] + Math.sin(angulo) * raio * raioNaFolha[0], centro[1] - Math.cos(angulo) * raio * raioNaFolha[1]);
    }
  }
  for (let anel = 0; anel < perfil.length - 1; anel++) {
    for (let gomo = 0; gomo < gomos; gomo++) {
      const daqui = anel * (gomos + 1) + gomo;
      const deFora = daqui + gomos + 1;
      indices.push(daqui, deFora, deFora + 1, daqui, deFora + 1, daqui + 1);
    }
  }
  const botao = new BufferGeometry();
  botao.setAttribute('position', new Float32BufferAttribute(posicoes, 3));
  botao.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  botao.setIndex(indices);
  botao.computeVertexNormals();
  return prepararParaImagem(botao);
}
