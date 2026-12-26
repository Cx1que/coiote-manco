import {
  REGRAS,
  descreverCombinacao,
  quantasPessoasFaltam,
  type AcaoDoJogador,
  type Combinacao,
  type Jogada,
  type JogadorNaMesa,
  type MesaPublica,
  type OpcoesDaVez,
} from '@coiote/compartilhado';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useObstaculo } from '../cena/etiquetas';
import { BarraDeTempo } from './BarraDeTempo';
import { vencedoresDaMao } from './combinacaoDaMesa';
import { NOMES_DAS_RUAS, contarPessoas, formatarFichas, listarNomes } from './textos';
import { useTempoRestante } from './useTempoRestante';

interface PropriedadesDoPainel {
  mesa: MesaPublica;
  eu: JogadorNaMesa;
  minhaCombinacao: Combinacao | null;
  aviso: string | null;
  enviar: (acao: AcaoDoJogador) => void;
  /** Aparece enquanto falta gente para começar. */
  botaoDeConvidar: ReactNode;
}

/** Diz o que está acontecendo e mostra só os botões que servem naquele momento. */
export function PainelDeJogo({ mesa, eu, minhaCombinacao, aviso, enviar, botaoDeConvidar }: PropriedadesDoPainel) {
  const { opcoes } = mesa;
  const tempo = useTempoRestante(mesa, REGRAS.segundosPorJogada);
  const { texto, tom } = descreverMomento(mesa, eu);
  const faltaGente = mesa.fase === 'espera' && quantasPessoasFaltam(mesa) > 0;
  const painelRef = useEspacoDoPainel();

  return (
    <section ref={painelRef} className="painel-de-jogo" data-minha-vez={opcoes !== null}>
      <header>
        <p className="momento" data-tom={tom} role="status">
          {aviso ?? texto}
        </p>
        {opcoes && tempo && <p className="segundos">{tempo.segundos} s</p>}
      </header>
      {minhaCombinacao && mesa.fase !== 'pagamento' && <p className="minha-combinacao">Você tem {comecarMinusculo(descreverCombinacao(minhaCombinacao))}</p>}
      {opcoes && <BarraDeTempo tempo={tempo} />}
      {faltaGente && <div className="linha-de-botoes">{botaoDeConvidar}</div>}
      {/* A chave muda a cada aposta nova, e o valor do aumento volta para o mínimo. */}
      {opcoes && <Jogadas key={`${mesa.mao}-${mesa.rua}-${mesa.apostaDaRua}`} mesa={mesa} eu={eu} opcoes={opcoes} enviar={enviar} />}
    </section>
  );
}

/**
 * O painel cresce na minha vez. Os nomes desviam dele, e o CSS recebe a altura para as folhas
 * de papel pararem logo em cima.
 */
function useEspacoDoPainel(): (elemento: HTMLElement | null) => (() => void) | undefined {
  const registrarObstaculo = useObstaculo('embaixo');
  return useCallback(
    (elemento: HTMLElement | null) => {
      const interfaceDoJogo = elemento?.closest<HTMLElement>('.interface');
      if (!elemento || !interfaceDoJogo) return;
      const esquecerObstaculo = registrarObstaculo(elemento);
      const observador = new ResizeObserver(() => interfaceDoJogo.style.setProperty('--altura-do-painel', `${elemento.offsetHeight}px`));
      observador.observe(elemento);
      return () => {
        observador.disconnect();
        esquecerObstaculo?.();
      };
    },
    [registrarObstaculo],
  );
}

const comecarMinusculo = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

type Tom = 'neutro' | 'bom' | 'ruim';

export function descreverMomento(mesa: MesaPublica, eu: JogadorNaMesa): { texto: string; tom: Tom } {
  switch (mesa.fase) {
    case 'espera': {
      const faltam = quantasPessoasFaltam(mesa);
      if (faltam === 0) return { texto: 'O dealer embaralha as cartas', tom: 'neutro' };
      return { texto: `${faltam === 1 ? 'Falta' : 'Faltam'} ${contarPessoas(faltam)} para começar`, tom: 'neutro' };
    }
    case 'entrega':
      return { texto: 'Cartas na mesa', tom: 'neutro' };
    case 'apostas': {
      if (mesa.vezDe === eu.id) return { texto: 'Sua vez', tom: 'neutro' };
      const daVez = mesa.jogadores.find((jogador) => jogador.id === mesa.vezDe);
      return { texto: `Vez de ${daVez?.nome ?? 'alguém'}`, tom: 'neutro' };
    }
    case 'comunitarias':
      return { texto: `O dealer abre o ${NOMES_DAS_RUAS[mesa.rua].toLowerCase()}`, tom: 'neutro' };
    case 'mostra':
      return { texto: 'Hora de mostrar as cartas', tom: 'neutro' };
    case 'pagamento':
      return descreverResultado(mesa, eu);
  }
}

function descreverResultado(mesa: MesaPublica, eu: JogadorNaMesa): { texto: string; tom: Tom } {
  const vencedores = vencedoresDaMao(mesa);
  const principal = vencedores[0];
  if (!principal?.desfecho) return { texto: 'O pote voltou para os donos', tom: 'neutro' };
  const { combinacao } = principal.desfecho;
  const como = combinacao ? ` com ${comecarMinusculo(descreverCombinacao(combinacao))}` : '';
  const meuGanho = eu.desfecho?.ganhou ?? 0;
  if (vencedores.length > 1) {
    const nomes = vencedores.map((jogador) => (jogador.id === eu.id ? 'você' : jogador.nome));
    const frase = `${listarNomes(nomes)} dividiram o pote${como}`;
    return { texto: frase.charAt(0).toUpperCase() + frase.slice(1), tom: meuGanho > 0 ? 'bom' : 'neutro' };
  }
  if (principal.id === eu.id) return { texto: `Você ganhou ${formatarFichas(meuGanho)}${como}`, tom: 'bom' };
  const paguei = (eu.desfecho?.lucro ?? 0) < 0;
  return { texto: `${principal.nome} ganhou ${formatarFichas(principal.desfecho.ganhou)}${como}`, tom: paguei ? 'ruim' : 'neutro' };
}

// ---------------------------------------------------------------------------
// Jogadas
// ---------------------------------------------------------------------------

const MAIOR_ESPERA_PELA_RESPOSTA = 1500;

interface PropriedadesDasJogadas {
  mesa: MesaPublica;
  eu: JogadorNaMesa;
  opcoes: OpcoesDaVez;
  enviar: (acao: AcaoDoJogador) => void;
}

function Jogadas({ mesa, eu, opcoes, enviar }: PropriedadesDasJogadas) {
  const { valorParaPagar, aumento } = opcoes;
  const [para, setPara] = useState(aumento?.minimo ?? 0);
  const { esperando, jogar } = useJogadaUnica(mesa, enviar);

  return (
    <div className="jogadas">
      {aumento && aumento.maximo > aumento.minimo && <EscolhaDoAumento mesa={mesa} opcoes={opcoes} aumento={aumento} para={para} aoMudar={setPara} />}
      <div className="botoes-das-jogadas">
        <BotaoDaJogada nome="Desistir" desligado={esperando} aoClicar={() => jogar({ tipo: 'desistir' })} />
        {valorParaPagar === 0 ? (
          <BotaoDaJogada nome="Passar" destaque="claro" desligado={esperando} aoClicar={() => jogar({ tipo: 'passar' })} />
        ) : (
          <BotaoDaJogada
            nome={valorParaPagar === eu.fichas ? 'Pagar tudo' : 'Pagar'}
            valor={valorParaPagar}
            destaque="claro"
            desligado={esperando}
            aoClicar={() => jogar({ tipo: 'pagar' })}
          />
        )}
        {aumento && (
          <BotaoDaJogada
            nome={para === aumento.maximo ? 'All-in' : mesa.apostaDaRua === 0 ? 'Apostar' : 'Aumentar para'}
            valor={para}
            destaque="vermelho"
            desligado={esperando}
            aoClicar={() => jogar({ tipo: 'aumentar', para })}
          />
        )}
      </div>
    </div>
  );
}

interface PropriedadesDoBotao {
  nome: string;
  valor?: number;
  destaque?: 'claro' | 'vermelho';
  desligado: boolean;
  aoClicar: () => void;
}

function BotaoDaJogada({ nome, valor, destaque, desligado, aoClicar }: PropriedadesDoBotao) {
  return (
    <button type="button" className={`botao botao-principal ${destaque ? `botao-${destaque}` : ''}`} disabled={desligado} onClick={aoClicar}>
      {nome}
      {valor !== undefined && <strong>{formatarFichas(valor)}</strong>}
    </button>
  );
}

/** Até a mesa responder, um clique repetido jogaria de novo sem querer. */
function useJogadaUnica(mesa: MesaPublica, enviar: (acao: AcaoDoJogador) => void) {
  const [mesaQuandoJoguei, setMesaQuandoJoguei] = useState<MesaPublica | null>(null);
  const esperando = mesaQuandoJoguei === mesa;
  useEffect(() => {
    if (!esperando) return;
    const espera = window.setTimeout(() => setMesaQuandoJoguei(null), MAIOR_ESPERA_PELA_RESPOSTA);
    return () => window.clearTimeout(espera);
  }, [esperando]);
  const jogar = (jogada: Jogada) => {
    setMesaQuandoJoguei(mesa);
    enviar({ tipo: 'jogar', jogada });
  };
  return { esperando, jogar };
}

/** Os valores andam de small blind em small blind; o último é sempre tudo o que a pessoa tem. */
const PASSO_DO_AUMENTO = REGRAS.smallBlind;

interface PropriedadesDoAumento {
  mesa: MesaPublica;
  opcoes: OpcoesDaVez;
  aumento: { minimo: number; maximo: number };
  para: number;
  aoMudar: (para: number) => void;
}

function EscolhaDoAumento({ mesa, opcoes, aumento, para, aoMudar }: PropriedadesDoAumento) {
  const { minimo, maximo } = aumento;
  const ajustar = (valor: number) => (valor >= maximo ? maximo : Math.max(minimo, Math.round(valor / PASSO_DO_AUMENTO) * PASSO_DO_AUMENTO));
  // Aumentar "o pote" é pagar o que falta e pôr mais um pote inteiro em cima.
  const fracaoDoPote = (fracao: number) => ajustar(mesa.apostaDaRua + fracao * (mesa.pote + opcoes.valorParaPagar));
  const atalhos = [
    { nome: 'Mínimo', valor: minimo },
    { nome: '½ pote', valor: fracaoDoPote(0.5) },
    { nome: 'Pote', valor: fracaoDoPote(1) },
    { nome: 'Tudo', valor: maximo },
  ];
  // Com pote pequeno, dois atalhos podem dar no mesmo valor: só o primeiro fica marcado.
  const escolhido = atalhos.find(({ valor }) => valor === para)?.nome;
  const passos = Math.ceil((maximo - minimo) / PASSO_DO_AUMENTO);

  return (
    <div className="aumento">
      <div className="atalhos" role="group" aria-label="Valores prontos">
        {atalhos.map(({ nome, valor }) => (
          <button key={nome} type="button" aria-pressed={nome === escolhido} onClick={() => aoMudar(valor)}>
            {nome}
          </button>
        ))}
      </div>
      <input
        type="range"
        aria-label="Valor do aumento"
        aria-valuetext={`${formatarFichas(para)} fichas`}
        min={0}
        max={passos}
        value={Math.ceil((para - minimo) / PASSO_DO_AUMENTO)}
        style={{ ['--parte' as string]: (para - minimo) / (maximo - minimo) }}
        onChange={(evento) => aoMudar(ajustar(minimo + Number(evento.target.value) * PASSO_DO_AUMENTO))}
      />
    </div>
  );
}
