import type { Aparencia, JogadorNaMesa, MesaPublica, Olhar } from '@coiote/compartilhado';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { CameraDoJogador, type Etapa } from './CameraDoJogador';
import { CartasNaMesa } from './Cartas';
import type { DiretorDaCena } from './DiretorDaCena';
import { Efeitos } from './Efeitos';
import { FichasNaMesa } from './Fichas';
import { Iluminacao } from './Iluminacao';
import { MesaDePoquer } from './MesaDePoquer';
import type { OlharDoJogador } from './OlharDoJogador';
import { QualidadeAutomatica } from './QualidadeAutomatica';
import { APARENCIA_DO_DEALER } from './dealer';
import { lugarDoDealer, lugarDoJogador } from './disposicao';
import { ProjetorDeEtiquetas } from './etiquetas';
import type { ControleDoPersonagem } from './personagem/ControleDoPersonagem';
import { Personagem } from './personagem/Personagem';
import { EXPOSICAO, REVELACAO } from './revelacao';
import { Saloon } from './saloon/Saloon';
import { alturaDoTremor } from './tremor';

interface PropriedadesDaCena {
  mesa: MesaPublica;
  /** Nulo para quem ainda não sentou. */
  eu: JogadorNaMesa | null;
  /** Cadeira da câmera: a minha ou, antes de sentar, a próxima livre. */
  meuAssento: number;
  etapa: Etapa;
  /** Aparência ainda não salva, enquanto a pessoa mexe no editor. */
  minhaAparencia: Aparencia;
  diretor: DiretorDaCena;
  olhar: OlharDoJogador;
  aoOlhar: (olhar: Olhar) => void;
  aoTocarNoAmigo: (jogadorId: string) => void;
  aoTocarNoVazio: () => void;
  aoFicarPronta: () => void;
  movimentoReduzido: boolean;
  children?: ReactNode;
}

/** Tempo até a câmera entrar na cabeça do personagem e ela deixar de ser desenhada. */
const MILISSEGUNDOS_ATE_ENTRAR_NA_CABECA = 1050;

export function CenaDoJogo(propriedades: PropriedadesDaCena) {
  const { mesa, eu, meuAssento, etapa, minhaAparencia, diretor, olhar, aoOlhar, aoTocarNoAmigo, aoTocarNoVazio, aoFicarPronta, movimentoReduzido, children } = propriedades;
  const amigos = mesa.jogadores.filter((jogador) => jogador.id !== eu?.id);
  const primeiraPessoa = usePrimeiraPessoa(etapa, movimentoReduzido);
  const dealer = useMemo(lugarDoDealer, []);
  const telaPequena = useMemo(() => Math.min(window.innerWidth, window.innerHeight) < 600, []);
  const [comSombras, setComSombras] = useState(true);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, telaPequena ? 1.6 : 1.75]}
      camera={{ fov: 45, near: 0.05, far: 30 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: REVELACAO, toneMappingExposure: EXPOSICAO }}
      onPointerMissed={aoTocarNoVazio}
      style={{ touchAction: 'none' }}
    >
      <CameraDoJogador assento={meuAssento} etapa={etapa} olhar={olhar} aoOlhar={aoOlhar} movimentoReduzido={movimentoReduzido} />
      <QualidadeAutomatica aoDesligarSombras={() => setComSombras(false)} />
      <Iluminacao comSombras={comSombras} telaPequena={telaPequena} />
      <Saloon movimentoReduzido={movimentoReduzido} aoFicarPronto={aoFicarPronta} />
      <MesaDePoquer />

      <CoisasSoltasNaMesa>
        <CartasNaMesa mesa={mesa} meuId={eu?.id ?? null} assentoDeQuemVe={meuAssento} />
        <FichasNaMesa mesa={mesa} assentoDeQuemVe={meuAssento} />
      </CoisasSoltasNaMesa>

      <Personagem aparencia={APARENCIA_DO_DEALER} traje="dealer" dealer lugar={dealer} controle={diretor.dealer} />
      {amigos.map((amigo) => (
        <PersonagemNaCadeira
          key={amigo.id}
          assento={amigo.assento}
          aparencia={amigo.aparencia}
          usaBarril={amigo.usaBarril}
          controle={diretor.controleDe(amigo.id)}
          aoTocar={etapa === 'mesa' ? () => aoTocarNoAmigo(amigo.id) : undefined}
        />
      ))}
      {etapa !== 'assistindo' && (
        <PersonagemNaCadeira
          assento={meuAssento}
          aparencia={minhaAparencia}
          usaBarril={eu?.usaBarril ?? false}
          controle={diretor.meuPersonagem}
          primeiraPessoa={primeiraPessoa}
        />
      )}
      <CabecaSegueACamera ativa={etapa === 'mesa'} olhar={olhar} controle={diretor.meuPersonagem} />

      <Efeitos central={diretor.efeitos} />
      <ProjetorDeEtiquetas />
      {children}
    </Canvas>
  );
}

function usePrimeiraPessoa(etapa: Etapa, movimentoReduzido: boolean): boolean {
  const [primeiraPessoa, setPrimeiraPessoa] = useState(false);
  useEffect(() => {
    if (etapa !== 'mesa') return setPrimeiraPessoa(false);
    const espera = window.setTimeout(() => setPrimeiraPessoa(true), movimentoReduzido ? 0 : MILISSEGUNDOS_ATE_ENTRAR_NA_CABECA);
    return () => window.clearTimeout(espera);
  }, [etapa, movimentoReduzido]);
  return primeiraPessoa;
}

interface PropriedadesNaCadeira {
  assento: number;
  aparencia: Aparencia;
  usaBarril: boolean;
  controle: ControleDoPersonagem;
  primeiraPessoa?: boolean;
  aoTocar?: (() => void) | undefined;
}

function PersonagemNaCadeira({ assento, aparencia, usaBarril, controle, primeiraPessoa = false, aoTocar }: PropriedadesNaCadeira) {
  const lugar = useMemo(() => lugarDoJogador(assento), [assento]);
  return (
    <Personagem
      aparencia={aparencia}
      traje={usaBarril ? 'barril' : undefined}
      lugar={lugar}
      controle={controle}
      primeiraPessoa={primeiraPessoa}
      aoTocar={aoTocar}
    />
  );
}

/** Meu personagem vira a cabeça junto com a câmera; no editor, ele encara quem está montando. */
function CabecaSegueACamera({ ativa, olhar, controle }: { ativa: boolean; olhar: OlharDoJogador; controle: ControleDoPersonagem }) {
  useFrame(() => {
    controle.olhar = ativa ? { giro: olhar.atual.giro, inclinacao: olhar.atual.inclinacao - 0.2 } : { giro: 0.12, inclinacao: -0.03 };
  });
  return null;
}

/** Tudo aqui dentro pula junto quando alguém bate na mesa. */
function CoisasSoltasNaMesa({ children }: { children: ReactNode }) {
  const grupoRef = useRef<Group>(null);
  useFrame(() => {
    if (grupoRef.current) grupoRef.current.position.y = alturaDoTremor();
  });
  return <group ref={grupoRef}>{children}</group>;
}
