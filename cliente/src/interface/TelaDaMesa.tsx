import type { AcaoDoJogador, JogadorNaMesa, MesaPublica } from '@coiote/compartilhado';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Retratos } from '../cena/EstudioDeRetratos';
import type { OlharDoJogador } from '../cena/OlharDoJogador';
import { useObstaculo } from '../cena/etiquetas';
import { olharEntreLugares } from '../cena/olhares';
import type { PreferenciasDeSom } from '../perfilSalvo';
import { CartasDoCentro } from './CartasDoCentro';
import { BotaoDeConvidar, Convite } from './Convite';
import { EtiquetasDaMesa, type Fala } from './EtiquetasDaMesa';
import { Expressoes } from './Expressoes';
import { Icones } from './Icones';
import { MenuDoAmigo } from './MenuDoAmigo';
import { MinhaMao } from './MinhaMao';
import { PainelDeJogo } from './PainelDeJogo';
import { Placar } from './Placar';
import { Recados, type Recado } from './Recados';
import { TabelaDeCombinacoes } from './TabelaDeCombinacoes';
import { TomateNaTela } from './TomateNaTela';
import { combinacaoDe, vencedoresDaMao } from './combinacaoDaMesa';

const MILISSEGUNDOS_DA_DICA = 10000;

interface PropriedadesDaTela {
  mesa: MesaPublica;
  eu: JogadorNaMesa;
  codigo: string;
  conectada: boolean;
  falas: readonly Fala[];
  aviso: string | null;
  recados: readonly Recado[];
  /** Instante da última tomatada, enquanto ela ainda escorre na tela. */
  tomatada: number | null;
  retratos: Retratos;
  olhar: OlharDoJogador;
  som: PreferenciasDeSom;
  aoAlternarSom: (qual: keyof PreferenciasDeSom) => void;
  amigoSelecionado: string | null;
  aoSelecionarAmigo: (jogadorId: string | null) => void;
  enviar: (acao: AcaoDoJogador) => void;
  aoTrocarDeRoupa: () => void;
  aoSair: () => void;
}

type Folha = 'convite' | 'placar' | 'combinacoes' | null;

/** Tudo o que aparece por cima da cena para quem está sentado. */
export function TelaDaMesa(propriedades: PropriedadesDaTela) {
  const { mesa, eu, codigo, conectada, falas, aviso, recados, tomatada, retratos, olhar, som, aoAlternarSom } = propriedades;
  const { amigoSelecionado, aoSelecionarAmigo, enviar, aoTrocarDeRoupa, aoSair } = propriedades;
  const [folha, setFolha] = useState<Folha>(null);
  const meuCantoRef = useObstaculo('embaixo');
  const alternarFolha = (escolhida: Folha) => setFolha((aberta) => (aberta === escolhida ? null : escolhida));

  const amigos = mesa.jogadores.filter((jogador) => jogador.id !== eu.id);
  const amigo = amigos.find((candidato) => candidato.id === amigoSelecionado);
  const minhaFala = falas.find((fala) => fala.jogadorId === eu.id);
  const minhaCombinacao = combinacaoDe(eu, mesa);
  const combinacaoVencedora = mesa.fase === 'pagamento' ? (vencedoresDaMao(mesa)[0]?.desfecho?.combinacao ?? null) : null;
  const giroAte = (assento: number) => olharEntreLugares(eu.assento, assento).giro;

  const tocarNoNome = (jogadorId: string, estaForaDaTela: boolean) => {
    const alvo = amigos.find((candidato) => candidato.id === jogadorId);
    if (alvo && estaForaDaTela) olhar.mirarEm({ giro: giroAte(alvo.assento), inclinacao: 0.16 });
    else aoSelecionarAmigo(amigoSelecionado === jogadorId ? null : jogadorId);
  };
  const amigoMaisPertoDoOlhar = (): string | null => {
    const distanciaDoOlhar = (candidato: JogadorNaMesa) => Math.abs(giroAte(candidato.assento) - olhar.alvo.giro);
    const [maisPerto] = [...amigos].sort((primeiro, segundo) => distanciaDoOlhar(primeiro) - distanciaDoOlhar(segundo));
    return maisPerto?.id ?? null;
  };

  return (
    <div className="interface">
      <EtiquetasDaMesa mesa={mesa} meuId={eu.id} falas={falas} aoTocarNoNome={tocarNoNome} />
      {amigo && <MenuDoAmigo key={amigo.id} mesa={mesa} amigo={amigo} eu={eu} enviar={enviar} aoFechar={() => aoSelecionarAmigo(null)} />}
      {minhaFala && (
        <p key={minhaFala.id} className="balao meu-balao">
          {minhaFala.texto}
        </p>
      )}

      <CartasDoCentro
        mesa={mesa}
        combinacao={combinacaoVencedora ?? minhaCombinacao}
        tabelaAberta={folha === 'combinacoes'}
        aoAlternarTabela={() => alternarFolha('combinacoes')}
      />
      <OpcoesDaMesa>
        <BotaoDoTopo rotulo="Convidar amigos" aberto={folha === 'convite'} aoClicar={() => alternarFolha('convite')}>
          <Icones.convidar />
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Música" ligado={som.musica} aoClicar={() => aoAlternarSom('musica')}>
          {som.musica ? <Icones.musicaLigada /> : <Icones.musicaDesligada />}
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Efeitos sonoros" ligado={som.efeitos} aoClicar={() => aoAlternarSom('efeitos')}>
          {som.efeitos ? <Icones.somLigado /> : <Icones.somDesligado />}
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Mudar o personagem" aoClicar={aoTrocarDeRoupa}>
          <Icones.chapeu />
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Placar da noite" aberto={folha === 'placar'} aoClicar={() => alternarFolha('placar')}>
          <Icones.placar />
        </BotaoDoTopo>
      </OpcoesDaMesa>
      {folha === 'placar' && <Placar mesa={mesa} meuId={eu.id} retratos={retratos} aoFechar={() => setFolha(null)} />}
      {folha === 'convite' && <Convite mesa={mesa} codigo={codigo} aoFechar={() => setFolha(null)} aoSair={aoSair} />}
      {folha === 'combinacoes' && <TabelaDeCombinacoes minha={minhaCombinacao} minhasCartas={eu.cartas} aoFechar={() => setFolha(null)} />}

      {conectada && <DicaInicial olhar={olhar} />}
      {conectada && <VoltarParaAMesa olhar={olhar} />}
      <footer className="rodape">
        <div ref={meuCantoRef} className="meu-canto">
          <Recados recados={recados} />
          <MinhaMao eu={eu} combinacao={combinacaoVencedora ?? minhaCombinacao} />
          <Expressoes eu={eu} retratos={retratos} enviar={enviar} descobrirAlvo={amigoMaisPertoDoOlhar} />
        </div>
        <PainelDeJogo
          mesa={mesa}
          eu={eu}
          minhaCombinacao={minhaCombinacao}
          aviso={aviso}
          enviar={enviar}
          botaoDeConvidar={<BotaoDeConvidar codigo={codigo} aoNaoCopiar={() => setFolha('convite')} />}
        />
      </footer>
      {tomatada !== null && <TomateNaTela key={tomatada} />}
    </div>
  );
}

/** Em tela larga, uma fileira de botões; no celular de pé, eles ficam guardados atrás de um só. */
function OpcoesDaMesa({ children }: { children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const obstaculoRef = useObstaculo('emCima');
  return (
    <nav ref={obstaculoRef} className="topo" aria-label="Opções da mesa" data-aberta={aberta}>
      <button type="button" className="botao-do-topo botao-das-opcoes" aria-label="Opções" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        <Icones.opcoes />
      </button>
      <div className="opcoes-da-mesa">{children}</div>
    </nav>
  );
}

interface PropriedadesDoBotaoDoTopo {
  rotulo: string;
  aoClicar: () => void;
  /** Para o que liga e desliga. */
  ligado?: boolean;
  /** Para o que abre uma folha. */
  aberto?: boolean;
  children: ReactNode;
}

function BotaoDoTopo({ rotulo, aoClicar, ligado, aberto, children }: PropriedadesDoBotaoDoTopo) {
  return (
    <button type="button" className="botao-do-topo" title={rotulo} aria-label={rotulo} aria-pressed={ligado} aria-expanded={aberto} onClick={aoClicar}>
      {children}
    </button>
  );
}

function DicaInicial({ olhar }: { olhar: OlharDoJogador }) {
  const [visivel, setVisivel] = useState(true);
  const longeDaMesa = useSyncExternalStore(olhar.assinar, olhar.estaLongeDaMesa);
  useEffect(() => {
    const espera = window.setTimeout(() => setVisivel(false), MILISSEGUNDOS_DA_DICA);
    return () => window.clearTimeout(espera);
  }, []);
  // Quem já virou a cabeça entendeu o recado.
  useEffect(() => {
    if (longeDaMesa) setVisivel(false);
  }, [longeDaMesa]);
  if (!visivel) return null;
  const celularDePe = window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches;
  return (
    <p className="dica">
      Arraste para olhar em volta e toque em um amigo para provocar.
      {celularDePe && ' Deite o celular para ver mais gente de uma vez.'}
    </p>
  );
}

function VoltarParaAMesa({ olhar }: { olhar: OlharDoJogador }) {
  const longeDaMesa = useSyncExternalStore(olhar.assinar, olhar.estaLongeDaMesa);
  const obstaculoRef = useObstaculo('emCima');
  if (!longeDaMesa) return null;
  return (
    <button ref={obstaculoRef} type="button" className="botao voltar-para-a-mesa" aria-label="Olhar para a mesa" onClick={() => olhar.voltarParaAMesa()}>
      <Icones.mesa />
      <span>Olhar para a mesa</span>
    </button>
  );
}
