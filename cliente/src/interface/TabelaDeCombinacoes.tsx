import { NOMES_DAS_CATEGORIAS, TABELA_DE_COMBINACOES, type CartaNaMesa, type Combinacao } from '@coiote/compartilhado';
import { useEffect, useRef } from 'react';
import { Carta } from './Carta';
import { Icones } from './Icones';

interface PropriedadesDaTabela {
  minha: Combinacao | null;
  /** Aparecem também aqui, porque em tela pequena o papel cobre as da mão. */
  minhasCartas: readonly CartaNaMesa[];
  aoFechar: () => void;
}

/** A cola que fica na parede do saloon: da combinação mais forte para a mais fraca. */
export function TabelaDeCombinacoes({ minha, minhasCartas, aoFechar }: PropriedadesDaTabela) {
  const minhaLinha = useRef<HTMLLIElement>(null);
  useEffect(() => {
    minhaLinha.current?.scrollIntoView({ block: 'nearest' });
  }, [minha?.categoria]);

  return (
    <div className="folha tabela-de-combinacoes" role="dialog" aria-label="Combinações de cartas">
      <header>
        <h2>Combinações</h2>
        {minhasCartas.length > 0 && (
          <div className="cartas-na-tabela" role="group" aria-label="Suas cartas">
            <p>Suas cartas</p>
            {minhasCartas.map((carta) => (
              <Carta key={carta.id} face={carta.face} />
            ))}
          </div>
        )}
        <button type="button" className="botao-fechar" aria-label="Fechar as combinações" onClick={aoFechar}>
          <Icones.fechar />
        </button>
      </header>
      <div className="lista">
        <p>Da mais forte para a mais fraca. Vale a melhor mão de cinco cartas, somando as suas e as da mesa.</p>
        <ol>
          {TABELA_DE_COMBINACOES.map(({ categoria, explicacao, exemplo, cartasQueFormam }) => {
            const eAMinha = categoria === minha?.categoria;
            return (
              <li key={categoria} ref={eAMinha ? minhaLinha : null} data-minha={eAMinha}>
                <div>
                  <h3>
                    {NOMES_DAS_CATEGORIAS[categoria]}
                    {eAMinha && <span>sua mão</span>}
                  </h3>
                  <p>{explicacao}</p>
                </div>
                <div className="exemplo" aria-hidden="true">
                  {exemplo.map((face, posicao) => (
                    <Carta key={`${face.valor}-${face.naipe}`} face={face} sobra={posicao >= cartasQueFormam} />
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
