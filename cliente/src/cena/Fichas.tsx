import type { MesaPublica } from '@coiote/compartilhado';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Mesh, Vector3 } from 'three';
import { DESVIO_DO_MONTE, RAIO_DAS_APOSTAS, RAIO_DO_MONTE, anguloDaCadeira, giroViradoPara, pontoNaMesa } from './disposicao';
import { geometriaDaPilha, materialDasFichas } from './pilhaDeFichas';
import { relogio, suavizar } from './tempo';

/** O pote fica depois das cartas comunitárias, para quem está olhando. */
const DISTANCIA_DO_POTE = -0.165;
const SEGUNDOS_DE_DESLIZE = 0.55;
/** Tempo para ver quem ganhou antes de as fichas andarem. */
const ESPERA_DO_PREMIO = 1.5;
const ESPERA_PARA_RECOLHER = 0.15;

/** Onde cada pessoa guarda as próprias fichas: à direita das cartas dela. */
export function lugarDoMonte(assento: number): Vector3 {
  return pontoNaMesa(anguloDaCadeira(assento), RAIO_DO_MONTE, DESVIO_DO_MONTE);
}

const lugarDaAposta = (assento: number): Vector3 => pontoNaMesa(anguloDaCadeira(assento), RAIO_DAS_APOSTAS);

export function FichasNaMesa({ mesa, assentoDeQuemVe }: { mesa: MesaPublica; assentoDeQuemVe: number }) {
  const { voos, aCaminhoDe } = useVoosDeFichas(mesa);
  const lugarDoPote = useMemo(() => pontoNaMesa(anguloDaCadeira(assentoDeQuemVe), DISTANCIA_DO_POTE), [assentoDeQuemVe]);
  const encontrar = (lugar: LugarDeFichas): Vector3 =>
    lugar === 'pote' ? lugarDoPote : lugar.tipo === 'monte' ? lugarDoMonte(lugar.assento) : lugarDaAposta(lugar.assento);

  return (
    <>
      {mesa.jogadores.map(({ id, assento, fichas, apostaDaRua }) => (
        <group key={id}>
          <Pilha valor={fichas - aCaminhoDe({ tipo: 'monte', assento })} troca="miuda" lugar={lugarDoMonte(assento)} giro={giroViradoPara(anguloDaCadeira(assento))} />
          <Pilha valor={apostaDaRua - aCaminhoDe({ tipo: 'aposta', assento })} lugar={lugarDaAposta(assento)} giro={giroViradoPara(anguloDaCadeira(assento))} />
        </group>
      ))}
      <Pilha valor={fichasNoPote(mesa) - aCaminhoDe('pote')} lugar={lugarDoPote} giro={giroViradoPara(anguloDaCadeira(assentoDeQuemVe))} />
      {voos.map(({ id, valor, origem, destino, inicio }) => (
        <PilhaDeslizando key={id} valor={valor} origem={encontrar(origem)} destino={encontrar(destino)} inicio={inicio} />
      ))}
    </>
  );
}

/** O que já foi recolhido para o centro, sem as apostas que ainda estão na frente de cada um. */
function fichasNoPote({ fase, pote, jogadores }: MesaPublica): number {
  if (fase === 'pagamento' || fase === 'espera') return 0;
  return pote - jogadores.reduce((soma, jogador) => soma + jogador.apostaDaRua, 0);
}

// ---------------------------------------------------------------------------
// Fichas que mudam de lugar
// ---------------------------------------------------------------------------

type LugarDeFichas = 'pote' | { tipo: 'monte' | 'aposta'; assento: number };

interface Voo {
  id: string;
  valor: number;
  origem: LugarDeFichas;
  destino: LugarDeFichas;
  inicio: number;
}

const chaveDoLugar = (lugar: LugarDeFichas): string => (lugar === 'pote' ? lugar : `${lugar.tipo}-${lugar.assento}`);
const fimDoVoo = (voo: Voo): number => voo.inicio + SEGUNDOS_DE_DESLIZE;

/**
 * Compara a mesa com a anterior e põe para deslizar o que mudou de lugar. Enquanto as fichas
 * não chegam, o destino mostra só o que já tinha.
 */
function useVoosDeFichas(mesa: MesaPublica): { voos: readonly Voo[]; aCaminhoDe: (lugar: LugarDeFichas) => number } {
  const [registro, setRegistro] = useState({ mesa, voos: [] as readonly Voo[] });
  if (registro.mesa !== mesa) {
    const agora = relogio.agora();
    const emAndamento = registro.voos.filter((voo) => fimDoVoo(voo) > agora);
    setRegistro({ mesa, voos: [...emAndamento, ...descobrirVoos(registro.mesa, mesa, agora)] });
  }
  const { voos } = registro;
  useEffect(() => {
    if (voos.length === 0) return;
    const proximoFim = Math.min(...voos.map(fimDoVoo));
    const espera = window.setTimeout(
      () => setRegistro((atual) => ({ ...atual, voos: atual.voos.filter((voo) => fimDoVoo(voo) > relogio.agora() + 0.01) })),
      Math.max(0, proximoFim - relogio.agora()) * 1000 + 20,
    );
    return () => window.clearTimeout(espera);
  }, [voos]);
  const aCaminhoDe = (lugar: LugarDeFichas) =>
    voos.filter((voo) => chaveDoLugar(voo.destino) === chaveDoLugar(lugar)).reduce((soma, voo) => soma + voo.valor, 0);
  return { voos, aCaminhoDe };
}

let vooAtual = 0;

function descobrirVoos(antes: MesaPublica, agora: MesaPublica, instante: number): Voo[] {
  const voos: Voo[] = [];
  const deslizar = (valor: number, origem: LugarDeFichas, destino: LugarDeFichas, espera = 0) => {
    if (valor > 0) voos.push({ id: `voo-${vooAtual++}`, valor, origem, destino, inicio: instante + espera });
  };
  const recolheuApostas = agora.jogadores.every((jogador) => jogador.apostaDaRua === 0);
  for (const jogador of agora.jogadores) {
    const { assento } = jogador;
    const apostaAnterior = antes.jogadores.find(({ id }) => id === jogador.id)?.apostaDaRua ?? 0;
    deslizar(jogador.apostaDaRua - apostaAnterior, { tipo: 'monte', assento }, { tipo: 'aposta', assento });
    if (recolheuApostas && maoSeguiu(antes, agora)) deslizar(apostaAnterior, { tipo: 'aposta', assento }, 'pote', ESPERA_PARA_RECOLHER);
    if (agora.fase === 'pagamento' && antes.fase !== 'pagamento') deslizar(jogador.desfecho?.ganhou ?? 0, 'pote', { tipo: 'monte', assento }, ESPERA_DO_PREMIO);
  }
  return voos;
}

const maoSeguiu = (antes: MesaPublica, agora: MesaPublica): boolean => antes.mao === agora.mao && agora.fase !== 'espera' && agora.fase !== 'entrega';

function PilhaDeslizando({ valor, origem, destino, inicio }: { valor: number; origem: Vector3; destino: Vector3; inicio: number }) {
  const malhaRef = useRef<Mesh>(null);
  const geometria = useMemo(() => geometriaDaPilha(valor), [valor]);
  useFrame(() => {
    if (!malhaRef.current) return;
    malhaRef.current.position.lerpVectors(origem, destino, suavizar(relogio.agora(), inicio, inicio + SEGUNDOS_DE_DESLIZE));
  });
  return <mesh ref={malhaRef} geometry={geometria} material={materialDasFichas} position={origem} castShadow receiveShadow />;
}

function Pilha({ valor, troca = 'exata', lugar, giro }: { valor: number; troca?: 'exata' | 'miuda'; lugar: Vector3; giro: number }) {
  const geometria = useMemo(() => (valor > 0 ? geometriaDaPilha(valor, troca) : null), [valor, troca]);
  return geometria && <mesh geometry={geometria} material={materialDasFichas} position={lugar} rotation-y={giro} castShadow receiveShadow />;
}

/** Presente de um amigo para outro, que passa por cima da mesa sem entrar no jogo. */
export function FichasDePresente({ valor, origem, destino, inicio }: { valor: number; origem: Vector3; destino: Vector3; inicio: number }) {
  return <PilhaDeslizando valor={valor} origem={origem} destino={destino} inicio={inicio} />;
}
