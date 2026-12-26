import { useFrame } from '@react-three/fiber';
import { useCallback, useRef } from 'react';
import { Vector3 } from 'three';

interface Etiqueta {
  elemento: HTMLElement;
  ponto: Vector3;
  /** Em vez de sumir, a etiqueta gruda na beirada da tela quando o ponto sai do campo de visão. */
  prendeNaBorda: boolean;
}

/** Elementos de HTML que acompanham pontos da cena (nomes, apostas, balões de fala). */
const etiquetas = new Set<Etiqueta>();

export function useEtiqueta(ponto: Vector3, prendeNaBorda = false): (elemento: HTMLElement | null) => void {
  const etiquetaAtual = useRef<Etiqueta | null>(null);
  if (etiquetaAtual.current) etiquetaAtual.current.ponto = ponto;
  return useCallback(
    (elemento: HTMLElement | null) => {
      if (etiquetaAtual.current) etiquetas.delete(etiquetaAtual.current);
      etiquetaAtual.current = elemento ? { elemento, ponto, prendeNaBorda } : null;
      if (etiquetaAtual.current) etiquetas.add(etiquetaAtual.current);
    },
    // O ponto é atualizado acima, sem precisar registrar a etiqueta de novo.
    [prendeNaBorda],
  );
}

type LugarFixo = 'emCima' | 'embaixo';

/** Pedaços fixos da interface que os nomes não podem cobrir, como as cartas do canto de cima e as minhas. */
const obstaculos = new Map<HTMLElement, LugarFixo>();

export function useObstaculo(lugar: LugarFixo): (elemento: HTMLElement | null) => (() => void) | undefined {
  return useCallback(
    (elemento: HTMLElement | null) => {
      if (!elemento) return;
      obstaculos.set(elemento, lugar);
      return () => obstaculos.delete(elemento);
    },
    [lugar],
  );
}

interface AreaOcupada {
  lugar: LugarFixo;
  area: DOMRect;
}

type Borda = 'esquerda' | 'direita';
type Tela = { width: number; height: number };

interface ForaDaTela {
  elemento: HTMLElement;
  /** Quanto falta virar a cabeça para enxergar o ponto. */
  distancia: number;
}

const pontoNaCamera = new Vector3();
const ESPACO_ENTRE_NOMES = 10;
const MARGEM_DA_BORDA = 14;

export function ProjetorDeEtiquetas() {
  useFrame(({ camera, size }) => {
    const foraDaTela: Record<Borda, ForaDaTela[]> = { esquerda: [], direita: [] };
    const areasOcupadas = [...obstaculos].map(([elemento, lugar]): AreaOcupada => ({ lugar, area: elemento.getBoundingClientRect() }));
    camera.updateMatrixWorld();
    for (const { elemento, ponto, prendeNaBorda } of etiquetas) {
      pontoNaCamera.copy(ponto).applyMatrix4(camera.matrixWorldInverse);
      const estaNaFrente = pontoNaCamera.z < -0.1;
      const lado = pontoNaCamera.x > 0 ? 'direita' : 'esquerda';
      const distancia = Math.abs(Math.atan2(pontoNaCamera.x, -pontoNaCamera.z));
      pontoNaCamera.applyMatrix4(camera.projectionMatrix);

      const posicaoX = (pontoNaCamera.x * 0.5 + 0.5) * size.width;
      const posicaoY = (-pontoNaCamera.y * 0.5 + 0.5) * size.height;
      const cabeNaTela = estaNaFrente && posicaoX > 0 && posicaoX < size.width;

      if (cabeNaTela) {
        const [largura, altura] = [elemento.offsetWidth, elemento.offsetHeight];
        const esquerda = Math.min(size.width - largura - MARGEM_DA_BORDA, Math.max(MARGEM_DA_BORDA, posicaoX - largura / 2));
        const topo = posicaoY - altura;
        if (prendeNaBorda) posicionar(elemento, ...desviar(areasOcupadas, { esquerda, topo: Math.max(MARGEM_DA_BORDA, topo), largura, altura }), 'dentro');
        else posicionar(elemento, esquerda, topo, 'dentro');
      } else if (prendeNaBorda) {
        foraDaTela[lado].push({ elemento, distancia });
      } else {
        elemento.style.visibility = 'hidden';
      }
    }
    empilharNaBorda(foraDaTela.esquerda, 'esquerda', size, areasOcupadas);
    empilharNaBorda(foraDaTela.direita, 'direita', size, areasOcupadas);
  });
  return null;
}

/**
 * Tira a etiqueta de cima dos pedaços fixos da interface pelo caminho mais curto: para o lado ou
 * para o meio da tela, descendo dos que ficam em cima e subindo dos que ficam embaixo.
 */
function desviar(areasOcupadas: readonly AreaOcupada[], etiqueta: { esquerda: number; topo: number; largura: number; altura: number }): [esquerda: number, topo: number] {
  let { esquerda, topo } = etiqueta;
  const { largura, altura } = etiqueta;
  const folga = MARGEM_DA_BORDA / 2;
  for (const { lugar, area } of areasOcupadas) {
    const cruza = esquerda + largura > area.left && esquerda < area.right + folga && topo + altura > area.top && topo < area.bottom + folga;
    if (!cruza) continue;
    const lados = [area.right + folga, area.left - folga - largura].filter((lado) => lado >= MARGEM_DA_BORDA && lado + largura <= window.innerWidth - MARGEM_DA_BORDA);
    const [ladoMaisPerto] = lados.sort((primeiro, segundo) => Math.abs(primeiro - esquerda) - Math.abs(segundo - esquerda));
    const topoLivre = lugar === 'emCima' ? area.bottom + folga : area.top - folga - altura;
    if (ladoMaisPerto !== undefined && Math.abs(ladoMaisPerto - esquerda) <= Math.abs(topoLivre - topo)) esquerda = ladoMaisPerto;
    else topo = topoLivre;
  }
  return [esquerda, topo];
}

/** Nomes de quem está fora da tela, um embaixo do outro; o mais fácil de alcançar vem primeiro. */
function empilharNaBorda(etiquetasForaDaTela: ForaDaTela[], borda: Borda, tela: Tela, areasOcupadas: readonly AreaOcupada[]): void {
  if (etiquetasForaDaTela.length === 0) return;
  etiquetasForaDaTela.sort((primeira, segunda) => primeira.distancia - segunda.distancia);
  const alturaDaPilha = etiquetasForaDaTela.reduce((soma, { elemento }) => soma + elemento.offsetHeight + ESPACO_ENTRE_NOMES, -ESPACO_ENTRE_NOMES);
  const [topoLivre, baseLivre] = vaoLivreNaBorda(borda, tela, areasOcupadas);
  let topo = Math.max(topoLivre, Math.min(baseLivre - alturaDaPilha, tela.height * (etiquetasForaDaTela.length > 1 ? 0.4 : 0.47)));
  for (const { elemento } of etiquetasForaDaTela) {
    const esquerda = borda === 'direita' ? tela.width - elemento.offsetWidth - MARGEM_DA_BORDA : MARGEM_DA_BORDA;
    posicionar(elemento, esquerda, topo, borda);
    topo += elemento.offsetHeight + ESPACO_ENTRE_NOMES;
  }
}

/** Entre o que está fixo em cima e o que está fixo embaixo, naquele lado da tela. */
function vaoLivreNaBorda(borda: Borda, tela: Tela, areasOcupadas: readonly AreaOcupada[]): [topo: number, base: number] {
  let [topo, base] = [MARGEM_DA_BORDA, tela.height - MARGEM_DA_BORDA];
  for (const { lugar, area } of areasOcupadas) {
    const encosta = borda === 'esquerda' ? area.left < tela.width * 0.2 : area.right > tela.width * 0.8;
    if (!encosta) continue;
    if (lugar === 'emCima') topo = Math.max(topo, area.bottom + ESPACO_ENTRE_NOMES);
    else base = Math.min(base, area.top - ESPACO_ENTRE_NOMES);
  }
  return [topo, base];
}

function posicionar(elemento: HTMLElement, esquerda: number, topo: number, borda: 'dentro' | Borda): void {
  elemento.style.visibility = 'visible';
  elemento.style.transform = `translate3d(${esquerda.toFixed(1)}px, ${topo.toFixed(1)}px, 0)`;
  if (elemento.dataset['borda'] !== borda) elemento.dataset['borda'] = borda;
}
