import type { JogadorNaMesa, MesaPublica } from '@coiote/compartilhado';
import { pedirRetrato, type Retratos } from '../cena/EstudioDeRetratos';
import { Foto } from './Expressoes';
import { Icones } from './Icones';
import { formatarFichas, formatarSaldo } from './textos';

/** O livro-caixa da noite: quem está rico, quem está quebrado. */
export function Placar({ mesa, meuId, retratos, aoFechar }: { mesa: MesaPublica; meuId: string; retratos: Retratos; aoFechar: () => void }) {
  const classificacao = [...mesa.jogadores].sort((primeiro, segundo) => segundo.estatisticas.lucro - primeiro.estatisticas.lucro);
  const maiorGanhador = classificacao[0]!;
  const donoDoMaiorPote = encontrarMaior(mesa.jogadores, (jogador) => jogador.estatisticas.maiorPote);
  const maisQuebrado = encontrarMaior(mesa.jogadores, (jogador) => jogador.estatisticas.recargas);

  return (
    <div className="folha placar" role="dialog" aria-label="Placar da noite">
      <header>
        <h2>Placar da noite</h2>
        <button type="button" className="botao-fechar" aria-label="Fechar o placar" onClick={aoFechar}>
          <Icones.fechar />
        </button>
      </header>
      <dl className="destaques">
        <div>
          <dt>Maior ganhador</dt>
          <dd>{maiorGanhador.estatisticas.lucro > 0 ? maiorGanhador.nome : 'Ninguém ainda'}</dd>
        </div>
        <div>
          <dt>Maior pote</dt>
          <dd>{donoDoMaiorPote ? `${donoDoMaiorPote.nome}, ${formatarFichas(donoDoMaiorPote.estatisticas.maiorPote)}` : 'Ninguém ainda'}</dd>
        </div>
        <div>
          <dt>Mais quebrado</dt>
          <dd>{maisQuebrado ? `${maisQuebrado.nome}, ${contarVezes(maisQuebrado.estatisticas.recargas)} de barril` : 'Ninguém ainda'}</dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th scope="col">Jogador</th>
            <th scope="col">Mãos</th>
            <th scope="col">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {classificacao.map(({ id, nome, aparencia, usaBarril, estatisticas }) => (
            <tr key={id} data-sou-eu={id === meuId}>
              <th scope="row">
                <span className="quem">
                  <Foto imagem={retratos.get(pedirRetrato(aparencia, usaBarril).chave)} />
                  {nome}
                </span>
              </th>
              <td>
                {estatisticas.maosGanhas} de {estatisticas.maosJogadas}
              </td>
              <td data-tom={estatisticas.lucro < 0 ? 'ruim' : 'bom'}>{formatarSaldo(estatisticas.lucro)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const contarVezes = (quantidade: number): string => (quantidade === 1 ? '1 vez' : `${quantidade} vezes`);

/** Quem tem o maior valor; ninguém, se todos estão em zero. */
function encontrarMaior(jogadores: readonly JogadorNaMesa[], medir: (jogador: JogadorNaMesa) => number): JogadorNaMesa | null {
  const [primeiro] = [...jogadores].sort((jogador, outroJogador) => medir(outroJogador) - medir(jogador));
  return primeiro && medir(primeiro) > 0 ? primeiro : null;
}
