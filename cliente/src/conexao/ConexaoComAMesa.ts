import {
  ABERTA_EM_OUTRO_LUGAR,
  CAMINHO_DA_CONEXAO,
  DESCANSO_DAS_PROVOCACOES,
  SEGUNDOS_ENTRE_SINAIS,
  contarProvocacao,
  eProvocacao,
  type AcaoDoJogador,
  type EventoDaMesa,
  type JogadorNaMesa,
  type MensagemDoCliente,
  type MensagemDoServidor,
  type MesaPublica,
  type PerfilDoJogador,
  type Provocacao,
} from '@coiote/compartilhado';
import { esquecerCadeira, guardarCadeira, lembrarCadeira } from './cadeiraGuardada';

export type SituacaoDaConexao = 'conectando' | 'conectada' | 'caiu' | 'abertaEmOutroLugar';

export interface EstadoDaConexao {
  readonly situacao: SituacaoDaConexao;
  readonly codigo: string | null;
  /** Nulo enquanto a pessoa só assiste. Muda sempre junto com a mesa em que ela aparece. */
  readonly meuId: string | null;
  readonly mesa: MesaPublica | null;
}

/** Além do que a mesa conta, a tela precisa saber quando a cadeira se perdeu e foi preciso sentar de novo. */
export type EventoDaConexao = EventoDaMesa | { tipo: 'sentouDeNovo' };

const MILISSEGUNDOS_PARA_CONECTAR = 12_000;
const MILISSEGUNDOS_PARA_RESPONDER = 4000;
const PRIMEIRA_ESPERA = 500;
const MAIOR_ESPERA = 8000;

/** Fala com o servidor e volta sozinha quando a internet falha. */
export class ConexaoComAMesa {
  private estado: EstadoDaConexao;
  private soquete: WebSocket | null = null;
  /** Prova de que a cadeira é minha. Só vale depois que o servidor reconhece. */
  private chave: string | null = null;
  private chaveApresentada: string | null = null;
  /** O servidor conta quem eu sou antes de mandar a mesa; os dois passam a valer juntos. */
  private meuIdNaProximaMesa: string | null = null;
  private perdeuACadeira = false;
  /** Mesa em que ainda não apareço, guardada enquanto a cadeira não volta. */
  private mesaSemMim: MesaPublica | null = null;
  private tentativas = 0;
  private esperandoResposta = false;
  private readonly ultimaVez: Record<Provocacao, number> = { emote: 0, frase: 0, tomate: 0, brinde: 0 };
  private esperaParaTentar = 0;
  private intervaloDosSinais = 0;
  private readonly ouvintesDoEstado = new Set<() => void>();
  private readonly ouvintesDosEventos = new Set<(evento: EventoDaConexao) => void>();

  constructor(codigo: string | null) {
    this.estado = { situacao: 'conectando', codigo, meuId: null, mesa: null };
  }

  lerEstado = (): EstadoDaConexao => this.estado;

  assinarEstado = (ouvinte: () => void): (() => void) => {
    this.ouvintesDoEstado.add(ouvinte);
    return () => this.ouvintesDoEstado.delete(ouvinte);
  };

  assinarEventos(ouvinte: (evento: EventoDaConexao) => void): () => void {
    this.ouvintesDosEventos.add(ouvinte);
    return () => this.ouvintesDosEventos.delete(ouvinte);
  }

  // -------------------------------------------------------------------------
  // O que a pessoa pode pedir
  // -------------------------------------------------------------------------

  sentar(perfil: PerfilDoJogador): void {
    this.mandar({ tipo: 'sentar', perfil });
  }

  mudarPerfil(perfil: PerfilDoJogador): void {
    this.mandar({ tipo: 'mudarPerfil', perfil });
  }

  levantar(): void {
    this.mandar({ tipo: 'levantar' });
  }

  enviar(acao: AcaoDoJogador): void {
    const { meuId, situacao } = this.estado;
    if (!meuId || situacao !== 'conectada') return;
    if (!eProvocacao(acao)) return this.mandar({ tipo: 'acao', acao });

    const agora = Date.now();
    if (agora - this.ultimaVez[acao.tipo] < DESCANSO_DAS_PROVOCACOES[acao.tipo]) return;
    this.ultimaVez[acao.tipo] = agora;
    this.mandar({ tipo: 'acao', acao });
    // Quem provoca vê na hora; o servidor só conta para os outros.
    this.contar(contarProvocacao(meuId, acao));
  }

  /** Traz de volta para esta aba a cadeira que foi aberta em outra. */
  voltarParaEstaAba(): void {
    this.mudarEstado({ situacao: 'caiu' });
    this.conectar();
  }

  // -------------------------------------------------------------------------
  // Ligar, cair e voltar
  // -------------------------------------------------------------------------

  ligar(): void {
    this.intervaloDosSinais = window.setInterval(() => this.darSinal(), SEGUNDOS_ENTRE_SINAIS * 1000);
    document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    window.addEventListener('online', this.conferirConexao);
    this.conectar();
  }

  encerrar(): void {
    window.clearInterval(this.intervaloDosSinais);
    window.clearTimeout(this.esperaParaTentar);
    document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
    window.removeEventListener('online', this.conferirConexao);
    this.abandonarSoquete();
  }

  private conectar(): void {
    window.clearTimeout(this.esperaParaTentar);
    this.abandonarSoquete();
    const soquete = new WebSocket(enderecoDaConexao());
    this.soquete = soquete;
    this.esperandoResposta = false;
    const limite = window.setTimeout(() => soquete.close(), MILISSEGUNDOS_PARA_CONECTAR);

    soquete.onopen = () => {
      const { codigo } = this.estado;
      const cadeira = this.chave ? { chave: this.chave, mesmaAba: true } : codigo ? lembrarCadeira(codigo) : null;
      this.chaveApresentada = cadeira?.chave ?? null;
      this.mandar({ tipo: 'chegar', codigo, chave: this.chaveApresentada, mesmaAba: cadeira?.mesmaAba ?? false });
    };
    soquete.onmessage = ({ data }) => {
      window.clearTimeout(limite);
      if (this.soquete !== soquete) return;
      this.esperandoResposta = false;
      this.receber(JSON.parse(String(data)) as MensagemDoServidor);
    };
    soquete.onclose = ({ code }) => {
      window.clearTimeout(limite);
      if (this.soquete !== soquete) return;
      this.soquete = null;
      if (code === ABERTA_EM_OUTRO_LUGAR) return this.mudarEstado({ situacao: 'abertaEmOutroLugar' });
      this.mudarEstado({ situacao: 'caiu' });
      this.tentarDeNovoDepois();
    };
  }

  /** Cada tentativa espera o dobro da anterior; o sorteio evita que a mesa inteira volte no mesmo instante. */
  private tentarDeNovoDepois(): void {
    const espera = Math.min(MAIOR_ESPERA, PRIMEIRA_ESPERA * 2 ** this.tentativas) * (0.75 + Math.random() * 0.5);
    this.tentativas++;
    this.esperaParaTentar = window.setTimeout(() => this.conectar(), espera);
  }

  private abandonarSoquete(): void {
    const soquete = this.soquete;
    this.soquete = null;
    soquete?.close();
  }

  /** O sinal também mantém a hospedagem gratuita acordada enquanto houver alguém na mesa. */
  private darSinal(): void {
    if (this.estado.situacao !== 'conectada') return;
    if (this.esperandoResposta) return this.reconectar();
    this.esperandoResposta = true;
    this.mandar({ tipo: 'sinal' });
  }

  private reconectar(): void {
    this.mudarEstado({ situacao: 'caiu' });
    this.conectar();
  }

  private readonly aoMudarVisibilidade = () => {
    if (document.visibilityState !== 'visible') return;
    this.conferirConexao();
    this.sentarDeNovo();
  };

  /** O celular mata a conexão quando a tela apaga, às vezes sem avisar: na volta, vale conferir. */
  private readonly conferirConexao = () => {
    if (this.estado.situacao === 'caiu') return this.conectar();
    if (this.estado.situacao !== 'conectada') return;
    this.esperandoResposta = true;
    this.mandar({ tipo: 'sinal' });
    window.setTimeout(() => {
      if (this.esperandoResposta && this.estado.situacao === 'conectada') this.reconectar();
    }, MILISSEGUNDOS_PARA_RESPONDER);
  };

  // -------------------------------------------------------------------------
  // O que o servidor conta
  // -------------------------------------------------------------------------

  private receber(mensagem: MensagemDoServidor): void {
    switch (mensagem.tipo) {
      case 'sinal':
        return;
      case 'chegou':
        return this.aoChegar(mensagem.codigo, mensagem.jogadorId);
      case 'sentou':
        this.ocuparCadeira(mensagem.chave);
        this.meuIdNaProximaMesa = mensagem.jogadorId;
        if (this.perdeuACadeira) this.contar({ tipo: 'sentouDeNovo' });
        this.perdeuACadeira = false;
        return;
      case 'levantou':
        this.chave = null;
        esquecerCadeira();
        this.meuIdNaProximaMesa = null;
        return;
      case 'recusa':
        // Se a mesa encheu nesse meio-tempo, não há cadeira para voltar.
        if (this.perdeuACadeira && this.mesaSemMim) this.mostrarMesa(this.mesaSemMim);
        this.perdeuACadeira = false;
        return this.contar(mensagem);
      case 'mesa':
        // Enquanto a cadeira não volta, a tela segue na mesa antiga em vez de pular para o editor.
        if (this.perdeuACadeira) this.mesaSemMim = mensagem.mesa;
        else this.mostrarMesa(mensagem.mesa);
        return;
      default:
        return this.contar(mensagem);
    }
  }

  private mostrarMesa(mesa: MesaPublica): void {
    this.mudarEstado({ mesa, meuId: this.meuIdNaProximaMesa });
    this.contar({ tipo: 'mesa', mesa });
  }

  private aoChegar(codigo: string, jogadorId: string | null): void {
    this.tentativas = 0;
    this.meuIdNaProximaMesa = jogadorId;
    this.perdeuACadeira = this.estado.meuId !== null && jogadorId === null;
    this.mudarEstado({ situacao: 'conectada', codigo });
    if (jogadorId && this.chaveApresentada) this.ocuparCadeira(this.chaveApresentada);
    else this.chave = null;
    this.sentarDeNovo();
  }

  /** A partir daqui a cadeira é desta aba, mesmo que a chave tenha vindo de outra que já fechou. */
  private ocuparCadeira(chave: string): void {
    this.chave = chave;
    guardarCadeira({ codigo: this.estado.codigo!, chave });
  }

  /** O servidor reiniciou ou a cadeira foi liberada: senta de novo, mas só se a pessoa estiver olhando. */
  private sentarDeNovo(): void {
    const eu = this.encontrarMeuJogador();
    if (!this.perdeuACadeira || !eu || document.visibilityState !== 'visible') return;
    this.sentar({ nome: eu.nome, aparencia: eu.aparencia });
  }

  private encontrarMeuJogador(): JogadorNaMesa | undefined {
    const { mesa, meuId } = this.estado;
    return mesa?.jogadores.find((jogador) => jogador.id === meuId);
  }

  // -------------------------------------------------------------------------
  // Bastidores
  // -------------------------------------------------------------------------

  private mandar(mensagem: MensagemDoCliente): void {
    if (this.soquete?.readyState === WebSocket.OPEN) this.soquete.send(JSON.stringify(mensagem));
  }

  private mudarEstado(mudanca: Partial<EstadoDaConexao>): void {
    this.estado = { ...this.estado, ...mudanca };
    this.ouvintesDoEstado.forEach((ouvinte) => ouvinte());
  }

  private contar(evento: EventoDaConexao): void {
    this.ouvintesDosEventos.forEach((ouvinte) => ouvinte(evento));
  }
}

function enderecoDaConexao(): string {
  const endereco = new URL(CAMINHO_DA_CONEXAO, window.location.href);
  endereco.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return endereco.toString();
}
