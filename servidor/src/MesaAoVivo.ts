import {
  DESCANSO_DAS_PROVOCACOES,
  JogadaInvalida,
  REGRAS,
  avancarMesa,
  comecarMao,
  contarProvocacao,
  criarMesa,
  encerrarVezPorTempo,
  encontrarJogador,
  jogar,
  levantarJogador,
  mandarFichas,
  marcarConexao,
  mostrarMesaPara,
  mudarPerfil,
  quantasPessoasFaltam,
  sentarJogador,
  type AcaoDeProvocacao,
  type AcaoDoJogador,
  type EstadoDaMesa,
  type EventoDaMesa,
  type Jogada,
  type MensagemDoServidor,
  type PerfilDoJogador,
  type Provocacao,
  type Sorteio,
} from '@coiote/compartilhado';
import { randomBytes } from 'node:crypto';

/** Uma aba aberta na mesa, sentada ou só assistindo. */
export interface Canal {
  enviar(mensagem: MensagemDoServidor): void;
  /** Usado quando a mesma pessoa abre a mesa em outro lugar. */
  encerrarPorTroca(): void;
}

/** Pausas, em milissegundos, para dar tempo de ver cada coisa acontecer. */
const RITMO = {
  antesDaMao: 1600,
  depoisDosBlinds: 750,
  entreCartas: 240,
  /** As apostas vão para o centro antes de o dealer virar a próxima carta. */
  recolhendoApostas: 1000,
  entreCartasDoFlop: 380,
  /** Sem mais apostas, cada carta que vira decide a mão: vale o suspense. */
  suspense: 1900,
  antesDeMostrar: 900,
  maosAbertas: 2600,
  resultadoNaTela: 5600,
  todosDesistiram: 3200,
  /** Quem está sem conexão não segura a mesa os 20 segundos inteiros. */
  vezDeQuemCaiu: 3000,
};

export const MINUTOS_COM_CADEIRA_GUARDADA = 10;

/** O jogo já respeita o descanso inteiro; a folga evita recusar mensagens que a internet juntou no caminho. */
const FOLGA_DO_DESCANSO = 0.6;

interface Pessoa {
  chave: string;
  canal: Canal | null;
  /** Quando dispara, a cadeira de quem caiu fica livre. */
  esperaDaCadeira: NodeJS.Timeout | null;
  ultimaVez: Record<Provocacao, number>;
}

/**
 * Uma mesa de verdade: guarda o baralho, conta o tempo e decide o que vale. Cada navegador
 * recebe só o que a sua pessoa pode ver: as próprias cartas e as comunitárias.
 */
export class MesaAoVivo {
  private mesa: EstadoDaMesa = criarMesa();
  private readonly pessoas = new Map<string, Pessoa>();
  private readonly canais = new Set<Canal>();
  private prazo: { termina: number | null; espera: NodeJS.Timeout } | null = null;
  private esperaDeQuemCaiu: NodeJS.Timeout | null = null;

  constructor(
    readonly codigo: string,
    private readonly sortear: Sorteio,
    private readonly aoEsvaziar: () => void,
  ) {}

  // -------------------------------------------------------------------------
  // Chegar, sentar, cair e voltar
  // -------------------------------------------------------------------------

  /** Entra para assistir, ou direto na própria cadeira se a chave for de alguém que caiu. */
  chegar(canal: Canal, chave: string | null, mesmaAba: boolean): string | null {
    this.canais.add(canal);
    const jogadorId = this.reconhecer(chave, mesmaAba);
    if (jogadorId) this.devolverCadeira(jogadorId, canal);
    canal.enviar({ tipo: 'chegou', codigo: this.codigo, jogadorId });
    if (jogadorId) this.pessoasMudaram();
    else canal.enviar(this.fotoDaMesaPara(null));
    return jogadorId;
  }

  sentar(canal: Canal, perfil: PerfilDoJogador): string {
    const jogadorId = `jogador-${randomBytes(6).toString('hex')}`;
    const chave = randomBytes(18).toString('base64url');
    this.mesa = sentarJogador(this.mesa, { id: jogadorId, ...perfil });
    this.pessoas.set(jogadorId, { chave, canal, esperaDaCadeira: null, ultimaVez: { emote: 0, frase: 0, tomate: 0, brinde: 0 } });
    canal.enviar({ tipo: 'sentou', jogadorId, chave });
    this.pessoasMudaram();
    return jogadorId;
  }

  mudarPerfil(jogadorId: string, perfil: PerfilDoJogador): void {
    this.mesa = mudarPerfil(this.mesa, jogadorId, perfil);
    this.publicar();
  }

  levantar(jogadorId: string): void {
    const pessoa = this.pessoas.get(jogadorId);
    if (!pessoa) return;
    if (pessoa.esperaDaCadeira) clearTimeout(pessoa.esperaDaCadeira);
    this.pessoas.delete(jogadorId);
    const mesaAntes = this.mesa;
    this.mesa = levantarJogador(this.mesa, jogadorId);
    pessoa.canal?.enviar({ tipo: 'levantou' });
    // A saída pode ter passado a vez ou encerrado a mão; nesse caso, o relógio recomeça.
    if (this.mesa.fase !== mesaAntes.fase || this.mesa.vezDe !== mesaAntes.vezDe) this.seguir();
    this.pessoasMudaram();
    this.fecharSeEstiverVazia();
  }

  /** A aba fechou ou a internet caiu: a cadeira fica guardada por alguns minutos. */
  sair(canal: Canal): void {
    this.canais.delete(canal);
    const jogadorId = this.descobrirDono(canal);
    if (jogadorId) {
      const pessoa = this.pessoas.get(jogadorId)!;
      pessoa.canal = null;
      pessoa.esperaDaCadeira = setTimeout(() => this.levantar(jogadorId), MINUTOS_COM_CADEIRA_GUARDADA * 60_000);
      this.mesa = marcarConexao(this.mesa, jogadorId, false);
      this.pessoasMudaram();
    }
    this.fecharSeEstiverVazia();
  }

  encerrar(): void {
    this.cancelarPrazo();
    if (this.esperaDeQuemCaiu) clearTimeout(this.esperaDeQuemCaiu);
    for (const { esperaDaCadeira } of this.pessoas.values()) if (esperaDaCadeira) clearTimeout(esperaDaCadeira);
    this.pessoas.clear();
    this.canais.clear();
  }

  private reconhecer(chave: string | null, mesmaAba: boolean): string | null {
    if (!chave) return null;
    const [jogadorId, pessoa] = [...this.pessoas].find(([, candidata]) => candidata.chave === chave) ?? [];
    if (!jogadorId || !pessoa) return null;
    // Outra aba do mesmo navegador entra como outra pessoa, a não ser que a cadeira esteja sem ninguém.
    return pessoa.canal === null || mesmaAba ? jogadorId : null;
  }

  private devolverCadeira(jogadorId: string, canal: Canal): void {
    const pessoa = this.pessoas.get(jogadorId)!;
    if (pessoa.esperaDaCadeira) clearTimeout(pessoa.esperaDaCadeira);
    if (pessoa.canal) {
      this.canais.delete(pessoa.canal);
      pessoa.canal.encerrarPorTroca();
    }
    pessoa.esperaDaCadeira = null;
    pessoa.canal = canal;
    this.mesa = marcarConexao(this.mesa, jogadorId, true);
  }

  /** Nulo para quem só assiste. */
  private descobrirDono(canal: Canal): string | null {
    for (const [jogadorId, pessoa] of this.pessoas) if (pessoa.canal === canal) return jogadorId;
    return null;
  }

  private fecharSeEstiverVazia(): void {
    if (this.canais.size === 0 && this.pessoas.size === 0) this.aoEsvaziar();
  }

  // -------------------------------------------------------------------------
  // Ações de quem está sentado
  // -------------------------------------------------------------------------

  /** Recusa com uma explicação para a pessoa; ninguém mais fica sabendo. */
  receberAcao(jogadorId: string, acao: AcaoDoJogador): void {
    try {
      this.executar(jogadorId, acao);
    } catch (erro) {
      if (!(erro instanceof JogadaInvalida)) throw erro;
      this.pessoas.get(jogadorId)?.canal?.enviar({ tipo: 'recusa', motivo: erro.message });
    }
  }

  private executar(jogadorId: string, acao: AcaoDoJogador): void {
    switch (acao.tipo) {
      case 'jogar':
        return this.concluirJogada(jogar(this.mesa, jogadorId, acao.jogada), jogadorId, acao.jogada);
      case 'mandarFichas':
        this.mesa = mandarFichas(this.mesa, jogadorId, acao.alvoId, acao.valor);
        this.contarParaTodos({ tipo: 'fichasEnviadas', jogadorId, alvoId: acao.alvoId, valor: acao.valor });
        return this.publicar();
      case 'olhar':
        return this.contarParaOsOutros(jogadorId, { tipo: 'olhar', jogadorId, olhar: acao.olhar });
      default:
        return this.provocar(jogadorId, acao);
    }
  }

  private concluirJogada(mesaNova: EstadoDaMesa, jogadorId: string, jogada: Jogada): void {
    this.mesa = mesaNova;
    this.contarParaTodos({ tipo: 'jogada', jogadorId, jogada: jogada.tipo });
    this.seguir();
    this.publicar();
  }

  private provocar(jogadorId: string, acao: AcaoDeProvocacao): void {
    const precisaDeAlvo = acao.tipo === 'tomate' || acao.tipo === 'brinde';
    if (precisaDeAlvo && (acao.alvoId === jogadorId || !this.pessoas.has(acao.alvoId))) return;
    if (this.podeProvocar(jogadorId, acao.tipo)) this.contarParaOsOutros(jogadorId, contarProvocacao(jogadorId, acao));
  }

  private podeProvocar(jogadorId: string, provocacao: Provocacao): boolean {
    const { ultimaVez } = this.pessoas.get(jogadorId)!;
    const agora = Date.now();
    if (agora - ultimaVez[provocacao] < DESCANSO_DAS_PROVOCACOES[provocacao] * FOLGA_DO_DESCANSO) return false;
    ultimaVez[provocacao] = agora;
    return true;
  }

  // -------------------------------------------------------------------------
  // Andamento da mão
  // -------------------------------------------------------------------------

  /** Alguém chegou, saiu, caiu ou voltou: talvez a mão possa começar, ou a vez precise andar. */
  private pessoasMudaram(): void {
    if (this.mesa.fase === 'espera') this.seguir();
    this.conferirVezDeQuemCaiu();
    this.publicar();
  }

  /** Marca o que acontece depois: o relógio de quem está na vez ou o próximo passo automático. */
  private seguir(): void {
    if (this.mesa.fase === 'apostas') {
      this.definirPrazo(REGRAS.segundosPorJogada * 1000, () => this.jogarPeloTempo());
      return this.conferirVezDeQuemCaiu();
    }
    if (this.mesa.fase === 'espera') {
      if (quantasPessoasFaltam(this.mesa) > 0) return this.cancelarPrazo();
      return this.definirPausa(RITMO.antesDaMao, () => this.trocarMesa(comecarMao(this.mesa, this.sortear)));
    }
    this.definirPausa(this.escolherPausa(), () => this.trocarMesa(avancarMesa(this.mesa)));
  }

  private trocarMesa(mesaNova: EstadoDaMesa): void {
    this.mesa = mesaNova;
    this.seguir();
    this.publicar();
  }

  /** Quanto esperar antes do próximo passo automático, conforme o que acabou de aparecer na mesa. */
  private escolherPausa(): number {
    const { fase, comunitarias, maosAbertas, jogadores } = this.mesa;
    switch (fase) {
      case 'entrega':
        return jogadores.some((jogador) => jogador.cartas.length > 0) ? RITMO.entreCartas : RITMO.depoisDosBlinds;
      case 'comunitarias': {
        const estaNoMeioDoFlop = comunitarias.length === 1 || comunitarias.length === 2;
        if (estaNoMeioDoFlop) return RITMO.entreCartasDoFlop;
        return maosAbertas ? RITMO.suspense : RITMO.recolhendoApostas;
      }
      case 'mostra':
        return maosAbertas ? RITMO.maosAbertas : RITMO.antesDeMostrar;
      default:
        return maosAbertas ? RITMO.resultadoNaTela : RITMO.todosDesistiram;
    }
  }

  private jogarPeloTempo(): void {
    const jogadorId = this.mesa.vezDe;
    const resultado = encerrarVezPorTempo(this.mesa);
    if (jogadorId && resultado) this.concluirJogada(resultado.mesa, jogadorId, resultado.jogada);
  }

  /** Se a pessoa da vez continuar sem conexão, ela passa ou desiste e a mão segue. */
  private conferirVezDeQuemCaiu(): void {
    if (this.esperaDeQuemCaiu) clearTimeout(this.esperaDeQuemCaiu);
    this.esperaDeQuemCaiu = this.vezEstaComQuemCaiu()
      ? setTimeout(() => {
          if (this.vezEstaComQuemCaiu()) this.jogarPeloTempo();
        }, RITMO.vezDeQuemCaiu)
      : null;
  }

  private vezEstaComQuemCaiu(): boolean {
    const { vezDe } = this.mesa;
    return vezDe !== null && !encontrarJogador(this.mesa, vezDe).conectado;
  }

  // -------------------------------------------------------------------------
  // Relógio e mensagens
  // -------------------------------------------------------------------------

  /** Tempo que aparece na tela, para jogar. */
  private definirPrazo(milissegundos: number, aoTerminar: () => void): void {
    this.cancelarPrazo();
    this.prazo = { termina: Date.now() + milissegundos, espera: setTimeout(aoTerminar, milissegundos) };
  }

  /** Pausa entre uma coisa e outra; não aparece na tela. */
  private definirPausa(milissegundos: number, aoTerminar: () => void): void {
    this.cancelarPrazo();
    this.prazo = { termina: null, espera: setTimeout(aoTerminar, milissegundos) };
  }

  private cancelarPrazo(): void {
    if (this.prazo) clearTimeout(this.prazo.espera);
    this.prazo = null;
  }

  private fotoDaMesaPara(quemVe: string | null): EventoDaMesa {
    const termina = this.prazo?.termina ?? null;
    const tempoRestante = termina === null ? null : Math.max(0, termina - Date.now());
    return { tipo: 'mesa', mesa: mostrarMesaPara(quemVe, this.mesa, tempoRestante) };
  }

  /** Cada pessoa recebe a mesa do próprio ponto de vista. */
  private publicar(): void {
    for (const canal of this.canais) canal.enviar(this.fotoDaMesaPara(this.descobrirDono(canal)));
  }

  private contarParaTodos(evento: EventoDaMesa): void {
    for (const canal of this.canais) canal.enviar(evento);
  }

  /** Quem fez já viu na própria tela, sem esperar a resposta do servidor. */
  private contarParaOsOutros(jogadorId: string, evento: EventoDaMesa): void {
    const canalDeQuemFez = this.pessoas.get(jogadorId)?.canal;
    for (const canal of this.canais) if (canal !== canalDeQuemFez) canal.enviar(evento);
  }
}
