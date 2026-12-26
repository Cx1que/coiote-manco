import type { Aparencia, Emote } from '@coiote/compartilhado';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { PerspectiveCamera, Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import { ambiente } from './desenho/tinta';
import type { Lugar } from './disposicao';
import { ControleDoPersonagem } from './personagem/ControleDoPersonagem';
import { Personagem } from './personagem/Personagem';
import { relogio } from './tempo';

/** Foto pedida pela interface: o rosto de alguém ou o meu personagem fazendo um emote. */
export interface PedidoDeRetrato {
  chave: string;
  aparencia: Aparencia;
  usaBarril: boolean;
  emote: Emote | null;
}

export type Retratos = ReadonlyMap<string, string>;

export function pedirRetrato(aparencia: Aparencia, usaBarril = false, emote: Emote | null = null): PedidoDeRetrato {
  const chave = [...Object.values(aparencia), usaBarril ? 'barril' : '', emote ?? 'rosto'].join();
  return { chave, aparencia, usaBarril, emote };
}

const TAMANHO_DO_RETRATO = 176;
/** Quadros até o corpo parar de balançar na pose nova. */
const QUADROS_PARA_POSAR = 4;
/** Instante mais expressivo de cada emote. */
const MOMENTO_DO_EMOTE: Record<Emote, number> = { cumprimentar: 1.1, aplaudir: 0.62, rir: 1.6, chorar: 1.6, baterNaMesa: 0.3, apontar: 1 };
const LUGAR_DA_POSE: Lugar = { posicao: new Vector3(0, 0, 0), giro: 0 };
const ALVO_DO_DEDO = new Vector3(1.4, 1.3, 2);

interface PropriedadesDoEstudio {
  pedidos: readonly PedidoDeRetrato[];
  aoRevelar: (chave: string, imagem: string) => void;
}

/** Fotografa os personagens um de cada vez, longe da cena, para usar as fotos na interface. */
export function EstudioDeRetratos({ pedidos, aoRevelar }: PropriedadesDoEstudio) {
  const [chavesProntas, setChavesProntas] = useState<ReadonlySet<string>>(new Set());
  const cena = useMemo(() => new Scene(), []);
  const camera = useMemo(() => new PerspectiveCamera(30, 1, 0.1, 10), []);
  const maquina = useThree((estado) => estado.gl);
  const pedidoAtual = pedidos.find((pedido) => !chavesProntas.has(pedido.chave));

  if (!pedidoAtual) return null;
  return createPortal(
    <Pose
      key={pedidoAtual.chave}
      pedido={pedidoAtual}
      aoFicarPronta={() => {
        enquadrarPose(camera, pedidoAtual.emote);
        aoRevelar(pedidoAtual.chave, fotografar(maquina, cena, camera));
        setChavesProntas((anteriores) => new Set(anteriores).add(pedidoAtual.chave));
      }}
    />,
    cena,
  );
}

function Pose({ pedido, aoFicarPronta }: { pedido: PedidoDeRetrato; aoFicarPronta: () => void }) {
  const controle = useMemo(() => new ControleDoPersonagem(), []);
  const quadros = useRef(0);
  const { emote } = pedido;

  useFrame(() => {
    if (emote) controle.animacao = { nome: emote, inicio: relogio.agora() - MOMENTO_DO_EMOTE[emote], alvo: emote === 'apontar' ? ALVO_DO_DEDO : null };
    quadros.current++;
    if (quadros.current === QUADROS_PARA_POSAR) aoFicarPronta();
  });
  return (
    <Personagem
      aparencia={pedido.aparencia}
      traje={pedido.usaBarril ? 'barril' : undefined}
      lugar={LUGAR_DA_POSE}
      controle={controle}
      retrato
    />
  );
}

/** No estúdio, o lampião fica na frente da pessoa, um pouco para o lado. */
const LAMPIAO_DO_ESTUDIO = new Vector3(-1.2, 2.6, 2.4);
const lampiaoDaCena = new Vector3();

const tamanhoDaTela = new Vector2();

/**
 * Usa a tela do próprio jogo: desenha o retrato em um canto, copia a imagem e deixa o quadro
 * seguir. A cena é desenhada por cima antes de aparecer, então ninguém vê a foto sendo tirada.
 */
function fotografar(maquina: WebGLRenderer, cena: Scene, camera: PerspectiveCamera): string {
  maquina.getSize(tamanhoDaTela);
  const lado = Math.min(TAMANHO_DO_RETRATO, tamanhoDaTela.x, tamanhoDaTela.y);
  maquina.setViewport(0, 0, lado, lado);
  maquina.setScissor(0, 0, lado, lado);
  maquina.setScissorTest(true);
  maquina.setClearColor(0x000000, 0);
  maquina.clear();
  lampiaoDaCena.copy(ambiente.lampiao.value);
  ambiente.lampiao.value.copy(LAMPIAO_DO_ESTUDIO);
  maquina.render(cena, camera);
  ambiente.lampiao.value.copy(lampiaoDaCena);
  const nitidez = maquina.getPixelRatio();
  const foto = Object.assign(document.createElement('canvas'), { width: TAMANHO_DO_RETRATO, height: TAMANHO_DO_RETRATO });
  const tela = maquina.domElement;
  foto.getContext('2d')!.drawImage(tela, 0, tela.height - lado * nitidez, lado * nitidez, lado * nitidez, 0, 0, TAMANHO_DO_RETRATO, TAMANHO_DO_RETRATO);
  maquina.setScissorTest(false);
  maquina.setViewport(0, 0, tamanhoDaTela.x, tamanhoDaTela.y);
  return foto.toDataURL('image/webp', 0.9);
}

function enquadrarPose(camera: PerspectiveCamera, emote: Emote | null): void {
  if (emote) {
    camera.fov = 27;
    camera.position.set(-0.16, 1.26, 1.62);
    camera.lookAt(-0.03, 1.14, 0);
  } else {
    camera.fov = 24;
    camera.position.set(0.24, 1.27, 1.2);
    camera.lookAt(0, 1.225, 0.05);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
