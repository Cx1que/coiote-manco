import type { Olhar } from '@coiote/compartilhado';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { OlharDoJogador } from './OlharDoJogador';
import { POSICAO_DOS_OLHOS, lugarDoJogador } from './disposicao';
import { aproximar, suavizar, relogio } from './tempo';
import { alturaDoTremor } from './tremor';

/** Montando o personagem, jogando ou, com a mesa cheia, só olhando. */
export type Etapa = 'personagem' | 'mesa' | 'assistindo';

interface PropriedadesDaCamera {
  assento: number;
  etapa: Etapa;
  olhar: OlharDoJogador;
  aoOlhar: (olhar: Olhar) => void;
  movimentoReduzido: boolean;
}

const SEGUNDOS_PARA_SENTAR = 1.5;
const MILISSEGUNDOS_ENTRE_AVISOS = 110;
const GRAUS = Math.PI / 180;

/** Câmera nos olhos de quem joga; no editor, ela fica na mesa olhando para o personagem. */
export function CameraDoJogador({ assento, etapa, olhar, aoOlhar, movimentoReduzido }: PropriedadesDaCamera) {
  const camera = useThree((estado) => estado.camera) as PerspectiveCamera;
  const areaDeToque = useThree((estado) => estado.gl.domElement);
  const tamanhoDaTela = useThree((estado) => estado.size);
  const giroDaVitrine = useRef({ alvo: 0.22, atual: 0.22 });
  const inicioDaTransicao = useRef<number | null>(null);
  const ultimoAviso = useRef({ instante: 0, giro: 0, inclinacao: 0 });

  useEffect(() => {
    if (etapa === 'mesa') inicioDaTransicao.current ??= relogio.agora();
    else inicioDaTransicao.current = null;
  }, [etapa]);

  useArrasto(areaDeToque, (deslocamentoX, deslocamentoY) => {
    if (etapa === 'assistindo') return;
    if (etapa === 'personagem') {
      const limite = 1.25;
      giroDaVitrine.current.alvo = Math.min(limite, Math.max(-limite, giroDaVitrine.current.alvo - deslocamentoX * 0.007));
      return;
    }
    // A cena acompanha o dedo: um arrasto de ponta a ponta vira o equivalente a uma tela.
    const radianosPorPixel = (camera.fov * GRAUS) / tamanhoDaTela.height;
    olhar.girar(deslocamentoX * radianosPorPixel * 1.15, -deslocamentoY * radianosPorPixel);
  });
  useTeclasDeDirecao(etapa === 'mesa', olhar);

  useFrame((_, segundosDoQuadro) => {
    const segundos = Math.min(segundosDoQuadro, 0.1);
    const lugar = lugarDoJogador(assento);
    const velocidade = 11;
    olhar.atual.giro = aproximar(olhar.atual.giro, olhar.alvo.giro, velocidade, segundos);
    olhar.atual.inclinacao = aproximar(olhar.atual.inclinacao, olhar.alvo.inclinacao, velocidade, segundos);
    giroDaVitrine.current.atual = aproximar(giroDaVitrine.current.atual, giroDaVitrine.current.alvo, 8, segundos);

    const tempoSentando = inicioDaTransicao.current === null ? 0 : relogio.agora() - inicioDaTransicao.current;
    const progresso = inicioDaTransicao.current === null ? 0 : movimentoReduzido ? 1 : suavizar(tempoSentando, 0, SEGUNDOS_PARA_SENTAR);

    if (etapa === 'assistindo') calcularVistaGeral();
    else calcularVitrine(lugar.posicao, lugar.giro, giroDaVitrine.current.atual);
    calcularCadeira(lugar.posicao, lugar.giro, olhar.atual, movimentoReduzido);
    camera.position.lerpVectors(posicaoNaVitrine, posicaoNaCadeira, progresso);
    // No meio do caminho a câmera sobe, para não atravessar a cabeça do personagem.
    camera.position.y += Math.sin(progresso * Math.PI) * 0.34;
    camera.quaternion.slerpQuaternions(giroNaVitrine, giroNaCadeira, progresso);

    enquadrar(camera, tamanhoDaTela, progresso, etapa === 'assistindo' ? 1.32 : 1);
    if (etapa === 'mesa') avisarOlhar(olhar.atual, ultimoAviso.current, aoOlhar);
  });

  return null;
}

// ---------------------------------------------------------------------------
// Onde a câmera fica
// ---------------------------------------------------------------------------

const eixoVertical = new Vector3(0, 1, 0);
const posicaoNaVitrine = new Vector3();
const giroNaVitrine = new Quaternion();
const posicaoNaCadeira = new Vector3();
const giroNaCadeira = new Quaternion();
const angulos = new Euler();
const auxiliar = new PerspectiveCamera();

function calcularVitrine(posicaoDaCadeira: Vector3, giroDaCadeira: number, giroDaVolta: number): void {
  posicaoNaVitrine.set(0, 1.3, 1.5).applyAxisAngle(eixoVertical, giroDaCadeira + giroDaVolta).add(posicaoDaCadeira);
  auxiliar.position.copy(posicaoNaVitrine);
  auxiliar.lookAt(posicaoDaCadeira.x, 1.14, posicaoDaCadeira.z);
  giroNaVitrine.copy(auxiliar.quaternion);
}

/** De pé atrás da mesa, com todo mundo no quadro. */
function calcularVistaGeral(): void {
  posicaoNaVitrine.set(0.45, 1.95, 2.9);
  auxiliar.position.copy(posicaoNaVitrine);
  auxiliar.lookAt(0, 0.86, -0.2);
  giroNaVitrine.copy(auxiliar.quaternion);
}

function calcularCadeira(posicaoDaCadeira: Vector3, giroDaCadeira: number, { giro, inclinacao }: Olhar, movimentoReduzido: boolean): void {
  posicaoNaCadeira.set(...POSICAO_DOS_OLHOS).applyAxisAngle(eixoVertical, giroDaCadeira).add(posicaoDaCadeira);
  if (!movimentoReduzido) posicaoNaCadeira.y += alturaDoTremor() * 0.35;
  giroNaCadeira.setFromEuler(angulos.set(-inclinacao, giroDaCadeira + Math.PI + giro, 0, 'YXZ'));
}

// ---------------------------------------------------------------------------
// Enquadramento
// ---------------------------------------------------------------------------

/**
 * Em tela larga cabe mais gente dos lados; em celular de pé a abertura vertical cresce para
 * os amigos não sumirem. O quadro se desloca para os painéis não cobrirem o que interessa.
 * A folga abre mais o quadro para quem só assiste enxergar a mesa inteira.
 */
function enquadrar(camera: PerspectiveCamera, { width: largura, height: altura }: { width: number; height: number }, progresso: number, folga: number): void {
  const proporcao = largura / altura;
  const aberturaHorizontal = proporcao < 0.8 ? interpolar(proporcao, 0.46, 0.8, 50, 75) : interpolar(proporcao, 0.8, 1.78, 75, 88);
  const aberturaNaCadeira = Math.min(88, Math.max(64, (2 * Math.atan(Math.tan((aberturaHorizontal * GRAUS) / 2) / proporcao)) / GRAUS));
  // Mesma condição que o CSS usa para colocar o editor do lado em vez de embaixo.
  const temPainelDoLado = largura >= 820 || (largura >= 600 && largura > altura);
  const aberturaNaVitrine = (temPainelDoLado ? 42 : 70) * folga;
  const abertura = aberturaNaVitrine + (aberturaNaCadeira - aberturaNaVitrine) * progresso;

  const metadeDoPainel = Math.min(440, largura * 0.5) / 2;
  // Na mesa, a cena vai um pouco para a direita: as cartas do canto de cima cobririam o amigo da esquerda.
  const deslocamentoX = temPainelDoLado ? metadeDoPainel * (1 - progresso) - largura * 0.075 * progresso : 0;
  const deslocamentoY = altura * ((temPainelDoLado ? 0 : 0.165) * (1 - progresso) + (temPainelDoLado ? 0.085 : 0.12) * progresso);
  if (deslocamentoX !== 0 || deslocamentoY !== 0) {
    camera.setViewOffset(largura, altura, deslocamentoX, deslocamentoY, largura, altura);
  } else if (camera.view?.enabled) {
    camera.clearViewOffset();
  }
  camera.fov = abertura;
  camera.aspect = proporcao;
  camera.updateProjectionMatrix();
}

function interpolar(valor: number, minimo: number, maximo: number, noMinimo: number, noMaximo: number): number {
  const fracao = Math.min(1, Math.max(0, (valor - minimo) / (maximo - minimo)));
  return noMinimo + (noMaximo - noMinimo) * fracao;
}

// ---------------------------------------------------------------------------
// Entrada: dedo, mouse e teclado
// ---------------------------------------------------------------------------

function useArrasto(area: HTMLElement, aoArrastar: (deslocamentoX: number, deslocamentoY: number) => void): void {
  const aoArrastarAtual = useRef(aoArrastar);
  aoArrastarAtual.current = aoArrastar;

  useEffect(() => {
    let ponteiro: { id: number; ultimoX: number; ultimoY: number } | null = null;
    const comecar = (evento: PointerEvent) => {
      if (ponteiro) return;
      ponteiro = { id: evento.pointerId, ultimoX: evento.clientX, ultimoY: evento.clientY };
      area.setPointerCapture(evento.pointerId);
      area.style.cursor = 'grabbing';
    };
    const mover = (evento: PointerEvent) => {
      if (ponteiro?.id !== evento.pointerId) return;
      aoArrastarAtual.current(evento.clientX - ponteiro.ultimoX, evento.clientY - ponteiro.ultimoY);
      ponteiro.ultimoX = evento.clientX;
      ponteiro.ultimoY = evento.clientY;
    };
    const soltar = (evento: PointerEvent) => {
      if (ponteiro?.id !== evento.pointerId) return;
      ponteiro = null;
      area.style.cursor = '';
    };
    area.addEventListener('pointerdown', comecar);
    area.addEventListener('pointermove', mover);
    area.addEventListener('pointerup', soltar);
    area.addEventListener('pointercancel', soltar);
    return () => {
      area.removeEventListener('pointerdown', comecar);
      area.removeEventListener('pointermove', mover);
      area.removeEventListener('pointerup', soltar);
      area.removeEventListener('pointercancel', soltar);
    };
  }, [area]);
}

function useTeclasDeDirecao(ativas: boolean, olhar: OlharDoJogador): void {
  useEffect(() => {
    if (!ativas) return;
    const passo = 0.22;
    const movimentos: Record<string, readonly [number, number]> = {
      ArrowLeft: [passo, 0],
      ArrowRight: [-passo, 0],
      ArrowUp: [0, -passo],
      ArrowDown: [0, passo],
    };
    const aoApertar = (evento: KeyboardEvent) => {
      const movimento = movimentos[evento.key];
      const estaDigitando = evento.target instanceof HTMLInputElement;
      if (!movimento || estaDigitando) return;
      evento.preventDefault();
      olhar.girar(...movimento);
    };
    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, [ativas, olhar]);
}

/** Avisa a mesa para onde a cabeça está virada, sem inundar a rede. */
function avisarOlhar(olhar: Olhar, ultimoAviso: { instante: number; giro: number; inclinacao: number }, aoOlhar: (olhar: Olhar) => void): void {
  const agora = performance.now();
  const mudou = Math.abs(olhar.giro - ultimoAviso.giro) + Math.abs(olhar.inclinacao - ultimoAviso.inclinacao) > 0.02;
  if (!mudou || agora - ultimoAviso.instante < MILISSEGUNDOS_ENTRE_AVISOS) return;
  Object.assign(ultimoAviso, { instante: agora, giro: olhar.giro, inclinacao: olhar.inclinacao });
  aoOlhar({ giro: olhar.giro, inclinacao: olhar.inclinacao });
}
