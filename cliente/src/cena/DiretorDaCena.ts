import { REGRAS, disputaOPote, type Emote, type EventoDaMesa, type Jogada, type JogadorNaMesa, type MesaPublica, type Olhar } from '@coiote/compartilhado';
import { Vector3 } from 'three';
import type { MesaDeSom } from '../som/MesaDeSom';
import { CentralDeEfeitos } from './Efeitos';
import { lugarDoMonte } from './Fichas';
import { ALTURA_DA_MESA, lugarDoDealer, lugarDoJogador } from './disposicao';
import { olharParaOPonto, rostoNoLugar } from './olhares';
import { ControleDoPersonagem } from './personagem/ControleDoPersonagem';
import { BATIDAS_NA_MESA, SAIDA_DO_TOMATE, TIM_TIM, TOQUES_AO_PASSAR, type NomeDaAnimacao } from './personagem/poses';
import { relogio } from './tempo';
import { tremerMesa } from './tremor';

const GESTO_DA_JOGADA: Record<Jogada['tipo'], NomeDaAnimacao> = {
  desistir: 'desistir',
  passar: 'passar',
  pagar: 'empurrarFichas',
  aumentar: 'empurrarFichas',
};
const SEGUNDOS_COM_TOMATE_NA_CARA = 5;
/** Quem perde a conexão fica de cabeça baixa, como quem cochilou na mesa. */
const COCHILO: Olhar = { giro: 0.1, inclinacao: 0.62 };
const OLHAR_PARA_A_MESA: Olhar = { giro: 0, inclinacao: 0.05 };
const MEIO_DA_MESA = new Vector3(0, ALTURA_DA_MESA, 0);

/** A partir daqui ganhar é festa e perder dói. */
const POTE_GRANDE = REGRAS.fichasIniciais * 0.6;
const PREJUIZO_QUE_DOI = REGRAS.fichasIniciais * 0.25;

interface AvisosParaATela {
  aoLevarTomate: () => void;
}

/** Transforma o que acontece na mesa em gestos, efeitos e sons. */
export class DiretorDaCena {
  readonly dealer = new ControleDoPersonagem();
  /** O mesmo controle vale antes e depois de sentar, para o meu personagem não dar um pulo. */
  readonly meuPersonagem = new ControleDoPersonagem();
  readonly efeitos = new CentralDeEfeitos();
  private readonly controles = new Map<string, ControleDoPersonagem>();
  private readonly esperas = new Set<number>();
  private mesaAnterior: MesaPublica | null = null;

  constructor(
    private readonly quemSouEu: () => string | null,
    private readonly som: MesaDeSom,
    private readonly avisos: AvisosParaATela,
  ) {}

  controleDe(jogadorId: string): ControleDoPersonagem {
    if (jogadorId === this.quemSouEu()) return this.meuPersonagem;
    let controle = this.controles.get(jogadorId);
    if (!controle) {
      controle = new ControleDoPersonagem();
      this.controles.set(jogadorId, controle);
    }
    return controle;
  }

  receber(evento: EventoDaMesa): void {
    switch (evento.tipo) {
      case 'mesa':
        this.acompanharMesa(evento.mesa);
        return;
      case 'jogada':
        return this.fazerJogada(evento.jogadorId, evento.jogada);
      case 'emote':
        return this.fazerEmote(evento.jogadorId, evento.emote, evento.alvoId);
      case 'tomate':
        return this.jogarTomate(evento.jogadorId, evento.alvoId);
      case 'brinde':
        return this.brindar(evento.jogadorId, evento.alvoId);
      case 'fichasEnviadas':
        return this.mandarFichas(evento.jogadorId, evento.alvoId, evento.valor);
      case 'frase':
        this.controleDe(evento.jogadorId).falar(1.3);
        return;
      case 'olhar':
        // Meu próprio personagem já segue a câmera, sem esperar a volta da mensagem.
        if (evento.jogadorId !== this.quemSouEu()) this.controleDe(evento.jogadorId).olhar = evento.olhar;
        return;
      case 'recusa':
        return;
    }
  }

  encerrar(): void {
    this.esperas.forEach((espera) => window.clearTimeout(espera));
    this.esperas.clear();
  }

  // -------------------------------------------------------------------------
  // Jogadas
  // -------------------------------------------------------------------------

  private fazerJogada(jogadorId: string, jogada: Jogada['tipo']): void {
    this.controleDe(jogadorId).tocar(GESTO_DA_JOGADA[jogada], MEIO_DA_MESA);
    if (jogada === 'passar') {
      for (const toque of TOQUES_AO_PASSAR) this.depoisDe(toque, () => this.som.tocar('toque'));
    } else {
      this.depoisDe(0.3, () => this.som.tocar(jogada === 'desistir' ? 'carta' : 'ficha'));
    }
  }

  // -------------------------------------------------------------------------
  // Emotes e provocações
  // -------------------------------------------------------------------------

  private fazerEmote(jogadorId: string, emote: Emote, alvoId: string | null): void {
    this.controleDe(jogadorId).tocar(emote, alvoId ? this.rostoDe(alvoId) : null);
    if (emote === 'aplaudir') this.som.tocar('palmas');
    if (emote === 'baterNaMesa') {
      for (const batida of BATIDAS_NA_MESA) {
        this.depoisDe(batida, () => {
          tremerMesa();
          this.som.tocar('pancada');
        });
      }
    }
  }

  private jogarTomate(jogadorId: string, alvoId: string): void {
    const rostoDeQuemJoga = this.rostoDe(jogadorId);
    const rostoDoAlvo = this.rostoDe(alvoId);
    if (!rostoDeQuemJoga || !rostoDoAlvo) return;
    this.controleDe(jogadorId).tocar('jogarTomate', rostoDoAlvo);

    this.depoisDe(SAIDA_DO_TOMATE, () => {
      this.som.tocar('arremesso');
      const direcao = rostoDoAlvo.clone().sub(rostoDeQuemJoga).normalize();
      const saida = rostoDeQuemJoga.clone().addScaledVector(direcao, 0.4);
      const chegada = rostoDoAlvo.clone().addScaledVector(direcao, -0.2);
      if (alvoId === this.quemSouEu()) chegada.y += 0.16;
      this.efeitos.lancarTomate(saida, chegada, () => {
        const alvo = this.controleDe(alvoId);
        alvo.sujoDeTomateAte = relogio.agora() + SEGUNDOS_COM_TOMATE_NA_CARA;
        alvo.tocar('levarTomate');
        this.som.tocar('tomatada');
        if (alvoId === this.quemSouEu()) this.avisos.aoLevarTomate();
      });
    });
  }

  private brindar(jogadorId: string, alvoId: string): void {
    const rostoDeQuemChama = this.rostoDe(jogadorId);
    const rostoDoAlvo = this.rostoDe(alvoId);
    if (!rostoDeQuemChama || !rostoDoAlvo) return;
    const encontroDosCopos = rostoDeQuemChama.clone().lerp(rostoDoAlvo, 0.5);
    this.controleDe(jogadorId).tocar('brindar', encontroDosCopos);
    this.controleDe(alvoId).tocar('brindar', encontroDosCopos);
    this.depoisDe(TIM_TIM, () => this.som.tocar('timTim'));
  }

  private mandarFichas(jogadorId: string, alvoId: string, valor: number): void {
    const remetente = this.jogadorDe(jogadorId);
    const destinatario = this.jogadorDe(alvoId);
    if (!remetente || !destinatario) return;
    this.controleDe(jogadorId).tocar('empurrarFichas', this.rostoDe(alvoId));
    this.som.tocar('ficha');
    this.efeitos.mandarFichas(lugarDoMonte(remetente.assento), lugarDoMonte(destinatario.assento), valor);
  }

  // -------------------------------------------------------------------------
  // Andamento da mão
  // -------------------------------------------------------------------------

  private acompanharMesa(mesa: MesaPublica): void {
    const antes = this.mesaAnterior;
    this.mesaAnterior = mesa;
    for (const { id, conectado } of mesa.jogadores) if (!conectado) this.controleDe(id).olhar = COCHILO;
    if (!antes) return;

    this.entregarCartasNovas(antes, mesa);
    this.receberESeDespedir(antes, mesa);
    for (const jogador of mesa.jogadores) {
      const jogadorAntes = antes.jogadores.find((candidato) => candidato.id === jogador.id);
      if (jogadorAntes) this.reagirAoJogador(jogadorAntes, jogador);
    }
    if (mesa.vezDe && mesa.vezDe !== antes.vezDe) this.chamarParaJogar(mesa.vezDe);
    if (mesa.fase === 'apostas' && antes.fase === 'entrega') this.espiarAsCartas(mesa);
    if (mesa.maosAbertas && !antes.maosAbertas) this.abrirAsMaos(mesa);
    if (mesa.fase === 'comunitarias' && antes.fase === 'apostas' && mesa.pote > 0) this.depoisDe(0.45, () => this.som.tocar('ficha'));
    if (mesa.fase === 'pagamento' && antes.fase !== 'pagamento') this.encerrarAMao(mesa);
    if (mesa.fase === 'espera' && antes.fase !== 'espera') this.dealer.olhar = OLHAR_PARA_A_MESA;
  }

  /** Quem chega é recebido com um brinde; quem sai deixa só a poeira na cadeira. */
  private receberESeDespedir(antes: MesaPublica, mesa: MesaPublica): void {
    const naoEstaEm = (outraMesa: MesaPublica) => (jogador: JogadorNaMesa) => !outraMesa.jogadores.some((candidato) => candidato.id === jogador.id);
    const chegaram = mesa.jogadores.filter(naoEstaEm(antes)).filter((jogador) => jogador.id !== this.quemSouEu());
    const sairam = antes.jogadores.filter(naoEstaEm(mesa));
    for (const { assento } of [...chegaram, ...sairam]) this.levantarPoeiraNaCadeira(assento);
    if (chegaram.length > 0) this.som.tocar('timTim');
  }

  private levantarPoeiraNaCadeira(assento: number): void {
    this.efeitos.levantarPoeira(lugarDoJogador(assento).posicao.clone().setY(0.9));
  }

  private entregarCartasNovas(antes: MesaPublica, mesa: MesaPublica): void {
    if (mesa.comunitarias.length > antes.comunitarias.length) {
      this.som.tocar('carta');
      this.dealer.olhar = OLHAR_PARA_A_MESA;
      this.dealer.tocar('virarCarta', MEIO_DA_MESA);
      return;
    }
    const cartasDeAntes = new Set(antes.jogadores.flatMap((jogador) => jogador.cartas.map((carta) => carta.id)));
    const quemRecebeu = mesa.jogadores.find((jogador) => jogador.cartas.some((carta) => !cartasDeAntes.has(carta.id)));
    const rosto = quemRecebeu && this.rostoDe(quemRecebeu.id);
    if (!rosto) return;
    this.som.tocar('carta');
    this.dealer.olhar = olharParaOPonto(lugarDoDealer(), rosto);
    this.dealer.tocar('distribuir', rosto);
  }

  /** Cada um confere as próprias cartas no seu tempo. As minhas já estão na minha frente. */
  private espiarAsCartas(mesa: MesaPublica): void {
    mesa.jogadores.filter(disputaOPote).forEach(({ id }, posicao) => {
      if (id !== this.quemSouEu()) this.depoisDe(0.25 + posicao * 0.4, () => this.controleDe(id).tocarSeEstiverLivre('espiar'));
    });
  }

  private abrirAsMaos(mesa: MesaPublica): void {
    for (const { id } of mesa.jogadores.filter(disputaOPote)) this.controleDe(id).tocar('mostrarCartas');
    this.som.tocar('carta');
  }

  private reagirAoJogador(antes: JogadorNaMesa, agora: JogadorNaMesa): void {
    const controle = this.controleDe(agora.id);
    if (agora.situacao === 'allIn' && antes.situacao === 'jogando') {
      controle.tocar('empurrarTudo');
      this.depoisDe(0.6, () => this.som.tocar('allIn'));
    }
    if (agora.usaBarril !== antes.usaBarril) {
      this.levantarPoeiraNaCadeira(agora.assento);
      controle.tocar(agora.usaBarril ? 'chorar' : 'comemorar');
    }
    if (agora.conectado && !antes.conectado) controle.olhar = OLHAR_PARA_A_MESA;
  }

  private chamarParaJogar(jogadorId: string): void {
    const rosto = this.rostoDe(jogadorId);
    if (rosto) this.dealer.olhar = olharParaOPonto(lugarDoDealer(), rosto);
    if (jogadorId === this.quemSouEu()) this.som.tocar('suaVez');
  }

  private encerrarAMao(mesa: MesaPublica): void {
    for (const { id, desfecho } of mesa.jogadores) {
      if (!desfecho) continue;
      const { ganhou, lucro } = desfecho;
      const controle = this.controleDe(id);
      if (lucro > 0) {
        const foiGrande = ganhou >= POTE_GRANDE;
        this.depoisDe(foiGrande ? 0.35 : 1.15, () => controle.tocar(foiGrande ? 'comemorar' : 'puxarFichas'));
        this.depoisDe(1.9, () => {
          this.som.tocar('ficha');
          const rosto = foiGrande && this.rostoDe(id);
          if (rosto) this.efeitos.jogarMoedas(rosto.add(new Vector3(0, 0.2, 0)));
        });
      } else if (lucro <= -PREJUIZO_QUE_DOI) {
        this.depoisDe(0.6, () => controle.tocar('lamentar'));
      }
    }
    const meuLucro = mesa.jogadores.find((jogador) => jogador.id === this.quemSouEu())?.desfecho?.lucro ?? 0;
    if (meuLucro > 0) this.depoisDe(0.3, () => this.som.tocar('ganhou'));
    else if (meuLucro <= -PREJUIZO_QUE_DOI) this.depoisDe(0.3, () => this.som.tocar('perdeu'));
  }

  // -------------------------------------------------------------------------
  // Peças internas
  // -------------------------------------------------------------------------

  private jogadorDe(jogadorId: string): JogadorNaMesa | undefined {
    return this.mesaAnterior?.jogadores.find((jogador) => jogador.id === jogadorId);
  }

  private rostoDe(jogadorId: string): Vector3 | null {
    const jogador = this.jogadorDe(jogadorId);
    return jogador ? rostoNoLugar(lugarDoJogador(jogador.assento)) : null;
  }

  private depoisDe(segundos: number, fazer: () => void): void {
    const espera = window.setTimeout(() => {
      this.esperas.delete(espera);
      fazer();
    }, segundos * 1000);
    this.esperas.add(espera);
  }
}
