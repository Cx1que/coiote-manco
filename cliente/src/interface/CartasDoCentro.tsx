import type { Combinacao, MesaPublica } from '@coiote/compartilhado';
import { useObstaculo } from '../cena/etiquetas';
import { Carta } from './Carta';
import { Icones } from './Icones';
import { cartasQueContam } from './combinacaoDaMesa';
import { NOMES_DAS_RUAS, formatarFichas } from './textos';

const QUANTAS_COMUNITARIAS = 5;

interface PropriedadesDoCentro {
  mesa: MesaPublica;
  /** A combinação cujas cartas ficam marcadas: a minha ou, no fim da mão, a de quem ganhou. */
  combinacao: Combinacao | null;
  tabelaAberta: boolean;
  aoAlternarTabela: () => void;
}

/** As cartas comunitárias sempre à vista, no canto de cima, para qualquer lado que a pessoa olhe. */
export function CartasDoCentro({ mesa, combinacao, tabelaAberta, aoAlternarTabela }: PropriedadesDoCentro) {
  const obstaculoRef = useObstaculo('emCima');
  const contam = cartasQueContam(combinacao);
  return (
    <section ref={obstaculoRef} className="centro" aria-label="Cartas comunitárias">
      <ol className="comunitarias">
        {Array.from({ length: QUANTAS_COMUNITARIAS }, (_, posicao) => {
          const carta = mesa.comunitarias[posicao];
          return (
            <li key={posicao}>
              {carta ? <Carta key={carta.id} face={carta} conta={contam.has(carta.id)} /> : <span className="vaga-da-carta" />}
            </li>
          );
        })}
      </ol>
      <div className="linha-do-centro">
        <p>
          {mesa.fase === 'espera' ? 'Cartas da mesa' : NOMES_DAS_RUAS[mesa.rua]}
          {mesa.pote > 0 && (
            <>
              , pote de <strong>{formatarFichas(mesa.pote)}</strong>
            </>
          )}
        </p>
        <button type="button" className="botao botao-de-combinacoes" aria-expanded={tabelaAberta} onClick={aoAlternarTabela}>
          <Icones.combinacoes />
          Combinações
        </button>
      </div>
    </section>
  );
}
