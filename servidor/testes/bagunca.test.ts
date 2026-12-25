import { REGRAS, type AcaoDoJogador, type Jogada } from '@coiote/compartilhado';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MesaAoVivo } from '../src/MesaAoVivo';
import { AbaDeTeste, sorteioPrevisivel } from './apoio';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const ACONTECIMENTOS = 6000;
/** Nenhuma fase pode passar disto sem a mesa mudar: seria uma mão travada. */
const SILENCIO_MAXIMO = (REGRAS.segundosPorJogada + 2) * 1000;

/**
 * Gente entrando, caindo, voltando, levantando e jogando em qualquer ordem, por milhares de
 * acontecimentos. A mesa não pode travar, quebrar nem mostrar a mão de ninguém antes da hora.
 */
describe.each([1, 2, 3, 4])('noite de bagunça %i', (semente) => {
  it('nunca trava a mesa', () => {
    const sortear = sorteioPrevisivel(semente * 7919);
    const escolher = <Item>(itens: readonly Item[]): Item | undefined => itens[Math.floor(sortear() * itens.length)];
    const mesaAoVivo = new MesaAoVivo('coiote-1234', sortear, () => {});
    const plateia = new AbaDeTeste(mesaAoVivo).chegar();
    let sentados: AbaDeTeste[] = [];
    let caidos: AbaDeTeste[] = [];
    let maosPagas = 0;
    let ultimaMudanca = Date.now();

    const acontecimentos: Record<string, () => void> = {
      sentar() {
        if (plateia.mesa.jogadores.length < REGRAS.maximoDeJogadores) sentados.push(new AbaDeTeste(mesaAoVivo).chegar().sentar('Zé'));
      },
      cair() {
        const quem = escolher(sentados);
        if (!quem) return;
        sentados = sentados.filter((aba) => aba !== quem);
        caidos.push(quem);
        mesaAoVivo.sair(quem);
      },
      voltar() {
        const quem = escolher(caidos);
        if (!quem) return;
        caidos = caidos.filter((aba) => aba !== quem);
        const deVolta = new AbaDeTeste(mesaAoVivo).chegar(quem.chave, sortear() < 0.5);
        // Se demorou demais, a cadeira já foi liberada e a pessoa só assiste.
        if (deVolta.jogadorId) {
          deVolta.mensagens.push(...quem.doTipo('sentou'));
          sentados.push(deVolta);
        } else {
          mesaAoVivo.sair(deVolta);
        }
      },
      levantar() {
        const quem = escolher(sentados);
        if (!quem) return;
        sentados = sentados.filter((aba) => aba !== quem);
        mesaAoVivo.levantar(quem.jogadorId);
        mesaAoVivo.sair(quem);
      },
      jogar() {
        const daVez = sentados.find((aba) => aba.jogadorId === plateia.mesa.vezDe);
        const opcoes = daVez?.mesa.opcoes;
        if (!daVez || !opcoes) return;
        const { valorParaPagar, aumento } = opcoes;
        const possiveis: Jogada[] = [
          { tipo: valorParaPagar === 0 ? 'passar' : 'pagar' },
          { tipo: valorParaPagar === 0 ? 'passar' : 'pagar' },
          { tipo: valorParaPagar === 0 ? 'passar' : 'desistir' },
        ];
        if (aumento) possiveis.push({ tipo: 'aumentar', para: sortear() < 0.3 ? aumento.maximo : aumento.minimo });
        daVez.jogar(escolher(possiveis)!);
        expect(daVez.doTipo('recusa')).toEqual([]);
      },
      provocar() {
        const [quem, alvo] = [escolher(sentados), escolher(plateia.mesa.jogadores)];
        const acao = escolher<AcaoDoJogador>([
          { tipo: 'tomate', alvoId: alvo?.id ?? '' },
          { tipo: 'emote', emote: 'rir', alvoId: null },
          { tipo: 'mandarFichas', alvoId: alvo?.id ?? '', valor: 100 },
        ]);
        if (!quem || !acao) return;
        quem.fazer(acao);
        // Mandar fichas pode ser recusado; o que importa é a mesa continuar de pé.
        quem.mensagens.splice(0, quem.mensagens.length, ...quem.mensagens.filter((mensagem) => mensagem.tipo !== 'recusa'));
      },
    };
    const frequencias = ['sentar', 'sentar', 'cair', 'voltar', 'voltar', 'voltar', 'levantar', ...Array<string>(16).fill('jogar'), 'provocar', 'provocar'];

    for (let contagem = 0; contagem < ACONTECIMENTOS; contagem++) {
      const mensagensAntes = plateia.mensagens.length;
      const faseAntes = plateia.mesa.fase;
      acontecimentos[escolher(frequencias)!]!();
      vi.advanceTimersByTime(Math.floor(sortear() * 1500));

      const { mesa } = plateia;
      if (plateia.mensagens.length !== mensagensAntes) ultimaMudanca = Date.now();
      if (mesa.fase === 'pagamento' && faseAntes !== 'pagamento') maosPagas++;

      expect(mesa.jogadores.filter((jogador) => jogador.conectado)).toHaveLength(sentados.length);
      if (mesa.fase !== 'espera') expect(Date.now() - ultimaMudanca).toBeLessThan(SILENCIO_MAXIMO);
      if (mesa.vezDe) expect(mesa.jogadores.find((jogador) => jogador.id === mesa.vezDe)?.situacao).toBe('jogando');
      expect(mesa.jogadores.every((jogador) => jogador.fichas >= 0 && Number.isInteger(jogador.fichas))).toBe(true);
      expect(new Set(mesa.jogadores.map((jogador) => jogador.assento)).size).toBe(mesa.jogadores.length);
      expect(new Set(mesa.jogadores.map((jogador) => jogador.nome)).size).toBe(mesa.jogadores.length);
      if (!mesa.maosAbertas) expect(mesa.jogadores.every((jogador) => jogador.cartas.every(({ face }) => face === null))).toBe(true);
      if (plateia.mensagens.length > 500) plateia.mensagens.splice(0, 400);
      for (const aba of sentados) if (aba.mensagens.length > 500) aba.mensagens.splice(1, 400);
    }
    expect(maosPagas).toBeGreaterThan(50);
    mesaAoVivo.encerrar();
  });
});
