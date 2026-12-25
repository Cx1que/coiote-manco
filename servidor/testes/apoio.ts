import type {
  AcaoDoJogador,
  Aparencia,
  Jogada,
  JogadorNaMesa,
  MensagemDoServidor,
  MesaPublica,
  Sorteio,
} from '@coiote/compartilhado';
import type { Canal, MesaAoVivo } from '../src/MesaAoVivo';

export const APARENCIA_QUALQUER: Aparencia = {
  rosto: 'calejado',
  tomDePele: '#d59f7a',
  cabelo: 'curto',
  corDoCabelo: '#1d1613',
  barba: 'bigode',
  roupa: 'colete',
  corDaRoupa: '#6e2620',
  chapeu: 'vaqueiro',
  corDoChapeu: '#4a2f1d',
  acessorio: 'nenhum',
};

/** Sequência sempre igual para a mesma semente: os testes não dependem da sorte. */
export function sorteioPrevisivel(semente: number): Sorteio {
  let estado = semente;
  return () => {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return estado / 2 ** 32;
  };
}

/** Um navegador de mentira, ligado direto na mesa, sem passar pela rede. */
export class AbaDeTeste implements Canal {
  readonly mensagens: MensagemDoServidor[] = [];
  foiTrocada = false;
  jogadorId = '';

  constructor(private readonly mesaAoVivo: MesaAoVivo) {}

  enviar(mensagem: MensagemDoServidor): void {
    this.mensagens.push(mensagem);
  }

  encerrarPorTroca(): void {
    this.foiTrocada = true;
  }

  chegar(chave: string | null = null, mesmaAba = false): this {
    this.jogadorId = this.mesaAoVivo.chegar(this, chave, mesmaAba) ?? '';
    return this;
  }

  sentar(nome: string): this {
    this.jogadorId = this.mesaAoVivo.sentar(this, { nome, aparencia: APARENCIA_QUALQUER });
    return this;
  }

  fazer(acao: AcaoDoJogador): void {
    this.mesaAoVivo.receberAcao(this.jogadorId, acao);
  }

  jogar(jogada: Jogada): void {
    this.fazer({ tipo: 'jogar', jogada });
  }

  /** Continua na mão gastando o mínimo: passa ou paga. */
  acompanhar(): void {
    this.jogar({ tipo: this.mesa.opcoes?.valorParaPagar === 0 ? 'passar' : 'pagar' });
  }

  get mesa(): MesaPublica {
    return this.doTipo('mesa').at(-1)!.mesa;
  }

  get eu(): JogadorNaMesa {
    return this.mesa.jogadores.find((jogador) => jogador.id === this.jogadorId)!;
  }

  get chave(): string {
    return this.doTipo('sentou').at(-1)!.chave;
  }

  doTipo<Tipo extends MensagemDoServidor['tipo']>(tipo: Tipo): Extract<MensagemDoServidor, { tipo: Tipo }>[] {
    return this.mensagens.filter((mensagem): mensagem is Extract<MensagemDoServidor, { tipo: Tipo }> => mensagem.tipo === tipo);
  }
}
