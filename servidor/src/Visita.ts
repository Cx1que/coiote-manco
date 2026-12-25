import { JogadaInvalida, type MensagemDoCliente, type MensagemDoServidor, type PerfilDoJogador } from '@coiote/compartilhado';
import { LimiteDeMensagens } from './LimiteDeMensagens';
import type { Canal, MesaAoVivo } from './MesaAoVivo';
import type { Salao } from './Salao';
import { lerMensagem } from './lerMensagem';

export interface Saida {
  enviar: (mensagem: MensagemDoServidor) => void;
  encerrarPorTroca: () => void;
  encerrarPorExcesso: () => void;
  encerrarPorLotacao: () => void;
}

/** Uma aba aberta no jogo: lembra em que mesa está e quem é, e repassa o que ela pede. */
export class Visita implements Canal {
  private mesa: MesaAoVivo | null = null;
  private jogadorId: string | null = null;
  private readonly limite = new LimiteDeMensagens();

  constructor(
    private readonly salao: Salao,
    private readonly saida: Saida,
  ) {}

  enviar(mensagem: MensagemDoServidor): void {
    this.saida.enviar(mensagem);
  }

  /** A cadeira já é de outra aba: o fechamento desta não pode mais mexer nela. */
  encerrarPorTroca(): void {
    this.mesa = null;
    this.jogadorId = null;
    this.saida.encerrarPorTroca();
  }

  irEmbora(): void {
    this.mesa?.sair(this);
    this.mesa = null;
    this.jogadorId = null;
  }

  receber(texto: string): void {
    if (!this.limite.aceitar()) {
      if (this.limite.passouDoTolerado) this.saida.encerrarPorExcesso();
      return;
    }
    const mensagem = lerMensagem(texto);
    if (!mensagem) return;
    if (mensagem.tipo === 'sinal') this.enviar({ tipo: 'sinal' });
    else if (!this.mesa) this.entrarNoSalao(mensagem);
    else if (this.jogadorId) this.atenderJogador(this.mesa, this.jogadorId, mensagem);
    else if (mensagem.tipo === 'sentar') this.sentar(this.mesa, mensagem.perfil);
  }

  /** Antes de dizer a que mesa veio, a visita não pode fazer mais nada. */
  private entrarNoSalao(mensagem: MensagemDoCliente): void {
    if (mensagem.tipo !== 'chegar') return;
    this.mesa = this.salao.encontrarMesa(mensagem.codigo);
    if (!this.mesa) return this.saida.encerrarPorLotacao();
    this.jogadorId = this.mesa.chegar(this, mensagem.chave, mensagem.mesmaAba);
  }

  private sentar(mesa: MesaAoVivo, perfil: PerfilDoJogador): void {
    try {
      this.jogadorId = mesa.sentar(this, perfil);
    } catch (erro) {
      if (!(erro instanceof JogadaInvalida)) throw erro;
      this.enviar({ tipo: 'recusa', motivo: erro.message });
    }
  }

  private atenderJogador(mesa: MesaAoVivo, jogadorId: string, mensagem: MensagemDoCliente): void {
    switch (mensagem.tipo) {
      case 'acao':
        return mesa.receberAcao(jogadorId, mensagem.acao);
      case 'mudarPerfil':
        return mesa.mudarPerfil(jogadorId, mensagem.perfil);
      case 'levantar':
        this.jogadorId = null;
        return mesa.levantar(jogadorId);
    }
  }
}
