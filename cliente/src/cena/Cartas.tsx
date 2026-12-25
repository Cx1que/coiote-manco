import type { CartaNaMesa, MesaPublica } from '@coiote/compartilhado';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferGeometry, Euler, Float32BufferAttribute, Group, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  const material = usePronto(carregarMaterialDasCartas);
  if (!material) return null;
  return (
    <>
      <BaralhoDoDealer material={material} />
      {cartasVisiveis.map((cartaPosicionada) => (
        <CartaAnimada key={cartaPosicionada.carta.id} material={material} {...cartaPosicionada} />
      ))}
      {mesa.assentoDoBotao !== null && <BotaoDoDealer assento={mesa.assentoDoBotao} material={material} />}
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

const ALTURA_DO_BARALHO = 0.018;
const NO_BARALHO = { giro: -0.35, inclinacao: 0, escala: 1, virada: 1 };
const eixoVertical = new Vector3(0, 1, 0);
const giroDaCarta = new Quaternion();
const viradaDaCarta = new Quaternion();
const angulos = new Euler();

function CartaAnimada({ carta, posicao, giro, inclinacao, escala, virada, material }: CartaPosicionada & { material: MeshStandardMaterial }) {
  const grupoRef = useRef<Group>(null);
  const atual = useRef({ posicao: LUGAR_DO_BARALHO.clone().setY(LUGAR_DO_BARALHO.y + ALTURA_DO_BARALHO), ...NO_BARALHO });
  const saida = useRef({ ...atual.current, posicao: atual.current.posicao.clone(), inicio: relogio.agora() });
  const geometria = useMemo(() => geometriaDaCarta(carta.face), [carta.face?.valor, carta.face?.naipe]);

  // Cada mudança de lugar (chegar, abrir no fim da mão, ser recolhida) começa um voo novo.
  useEffect(() => {
    saida.current = { ...atual.current, posicao: atual.current.posicao.clone(), inicio: relogio.agora() };
  }, [posicao.x, posicao.z, giro, inclinacao, escala, virada]);

  useFrame(() => {
    if (!grupoRef.current) return;
    const progresso = suavizar(relogio.agora() - saida.current.inicio, 0, SEGUNDOS_DE_VOO);
    const entre = (inicio: number, fim: number) => inicio + (fim - inicio) * progresso;
    const distancia = saida.current.posicao.distanceTo(posicao);
    const estaVirando = Math.abs(saida.current.virada - (virada ? 1 : 0));
    const alturaDoVoo = Math.sin(progresso * Math.PI) * (distancia * 0.05 + estaVirando * 0.075);

    atual.current.posicao.lerpVectors(saida.current.posicao, posicao, progresso);
    atual.current.giro = entre(saida.current.giro, giro);
    atual.current.inclinacao = entre(saida.current.inclinacao, inclinacao);
    atual.current.escala = entre(saida.current.escala, escala);
    atual.current.virada = entre(saida.current.virada, virada ? 1 : 0);

    grupoRef.current.position.copy(atual.current.posicao);
    grupoRef.current.position.y += alturaDoVoo;
    giroDaCarta.setFromAxisAngle(eixoVertical, atual.current.giro);
    viradaDaCarta.setFromEuler(angulos.set(atual.current.inclinacao, 0, atual.current.virada * Math.PI));
    grupoRef.current.quaternion.multiplyQuaternions(giroDaCarta, viradaDaCarta);
    grupoRef.current.scale.setScalar(atual.current.escala);
  });

  return (
    <group ref={grupoRef}>
      <mesh geometry={geometria} material={material} castShadow receiveShadow />
    </group>
  );
}

function BaralhoDoDealer({ material }: { material: MeshStandardMaterial }) {
  const geometria = useMemo(criarBaralho, []);
  return <mesh geometry={geometria} material={material} position={LUGAR_DO_BARALHO} rotation-y={NO_BARALHO.giro} castShadow receiveShadow />;
}

const RAIO_DO_BOTAO = 0.026;

/** O botão anda uma cadeira por mão. */
function BotaoDoDealer({ assento, material }: { assento: number; material: MeshStandardMaterial }) {
  const grupoRef = useRef<Group>(null);
  const geometria = useMemo(criarBotao, []);
  const destino = useMemo(() => pontoNaMesa(anguloDaCadeira(assento), 0.42, -0.15, 0), [assento]);
  const giro = giroViradoPara(anguloDaCadeira(assento));
  useFrame((_, segundos) => {
    if (!grupoRef.current) return;
    grupoRef.current.position.lerp(destino, 1 - Math.exp(-6 * Math.min(segundos, 0.1)));
  });
  return (
    <group ref={grupoRef} position={destino} rotation-y={giro}>
      <mesh geometry={geometria} material={material} castShadow receiveShadow />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Geometria e material
// ---------------------------------------------------------------------------

async function carregarMaterialDasCartas(): Promise<MeshStandardMaterial> {
  const folha = await carregarTextura('mesa/baralho.webp');
  folha.anisotropy = 8;
  return new MeshStandardMaterial({ map: folha, color: '#e2ddd4', roughness: 0.92 });
}

const geometriasProntas = new Map<string, BufferGeometry>();

function geometriaDaCarta(face: CartaNaMesa['face']): BufferGeometry {
  const chave = face ? `${face.valor}-${face.naipe}` : 'verso';
  let geometria = geometriasProntas.get(chave);
  if (!geometria) geometriasProntas.set(chave, (geometria = mergeGeometries([criarLado(recorteDaCarta(face), ESPESSURA), criarLado(recorteDaCarta(null), -ESPESSURA)])));
  return geometria;
}

function contornoDaCarta(): Shape {
  const x = LARGURA_DA_CARTA / 2;
  const y = COMPRIMENTO_DA_CARTA / 2;
  const raio = 0.0055;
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
function criarLado({ esquerda, base, largura, altura }: Recorte, alturaDoLado: number): BufferGeometry {
  const lado = new ShapeGeometry(contornoDaCarta(), 4);
  const posicoes = lado.getAttribute('position');
  const uv = lado.getAttribute('uv');
  for (let vertice = 0; vertice < posicoes.count; vertice++) {
    uv.setXY(vertice, esquerda + (posicoes.getX(vertice) / LARGURA_DA_CARTA + 0.5) * largura, base + (posicoes.getY(vertice) / COMPRIMENTO_DA_CARTA + 0.5) * altura);
  }
  lado.rotateX(-Math.PI / 2);
  if (alturaDoLado < 0) lado.rotateZ(Math.PI);
  return lado.translate(0, alturaDoLado / 2, 0);
}

/** O resto do baralho, um pouco desarrumado, com o verso para cima. */
function criarBaralho(): BufferGeometry {
  const verso = recorteDaCarta(null);
  const quantasFolhas = 9;
  return mergeGeometries(
    Array.from({ length: quantasFolhas }, (_, indice) =>
      criarLado(verso, ESPESSURA)
        .rotateY(Math.sin(indice * 5.1) * 0.035)
        .translate(Math.sin(indice * 3.7) * 0.0008, ((indice + 1) / quantasFolhas) * ALTURA_DO_BARALHO, Math.cos(indice * 2.9) * 0.0008),
    ),
  );
}

function criarBotao(): BufferGeometry {
  const { esquerda, base, largura, altura } = recorteDoBotao();
  const centro = [esquerda + largura / 2, base + altura / 2] as const;
  // Na folha, a peça ocupa a largura da casa; na vertical, a mesma medida é uma fração menor.
  const raioNaFolha = [largura * 0.47, altura * 0.47 * (LARGURA_DA_CARTA / COMPRIMENTO_DA_CARTA)] as const;
  const perfil = [[0, 0.0075], [0.9, 0.0075], [1, 0.0055], [1, 0]] as const;
  const gomos = 28;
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
      const a = anel * (gomos + 1) + gomo;
      const b = a + gomos + 1;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const botao = new BufferGeometry();
  botao.setAttribute('position', new Float32BufferAttribute(posicoes, 3));
  botao.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  botao.setIndex(indices);
  botao.computeVertexNormals();
  return botao;
}
