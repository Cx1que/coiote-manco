import {
  TABELA_DE_COMBINACOES,
  cartasAbertas,
  disputaOPote,
  melhorCombinacao,
  type Combinacao,
  type JogadorNaMesa,
  type MesaPublica,
} from '@coiote/compartilhado';

/** O melhor que a pessoa consegue agora com as cartas dela e as da mesa. */
export function combinacaoDe(jogador: JogadorNaMesa, mesa: MesaPublica): Combinacao | null {
  if (!disputaOPote(jogador)) return null;
  const cartasDaMao = cartasAbertas(jogador.cartas);
  return cartasDaMao.length < 2 ? null : melhorCombinacao([...cartasDaMao, ...mesa.comunitarias]);
}

/** Ids das cartas que fazem a combinação valer, sem as que só completam a mão. */
export function cartasQueContam(combinacao: Combinacao | null): ReadonlySet<string> {
  if (!combinacao) return new Set();
  const { cartasQueFormam } = TABELA_DE_COMBINACOES.find((linha) => linha.categoria === combinacao.categoria)!;
  return new Set(combinacao.cartas.slice(0, cartasQueFormam).map((carta) => carta.id));
}

/** Quem levou a maior parte do pote. No empate, vêm todos os que dividiram. */
export function vencedoresDaMao(mesa: MesaPublica): JogadorNaMesa[] {
  const maiorGanho = Math.max(0, ...mesa.jogadores.map((jogador) => jogador.desfecho?.ganhou ?? 0));
  // Na divisão, uma ficha pode sobrar para um dos dois.
  return maiorGanho === 0 ? [] : mesa.jogadores.filter((jogador) => (jogador.desfecho?.ganhou ?? 0) >= maiorGanho - 1);
}
