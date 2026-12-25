import type { Combinacao, JogadorNaMesa } from '@coiote/compartilhado';
import { Carta } from './Carta';
import { Icones } from './Icones';
import { cartasQueContam } from './combinacaoDaMesa';
import { formatarFichas } from './textos';

/** Minhas cartas e minhas fichas, para quem está olhando para o outro lado do saloon. */
export function MinhaMao({ eu, combinacao }: { eu: JogadorNaMesa; combinacao: Combinacao | null }) {
  const contam = cartasQueContam(combinacao);
  return (
    <div className="minha-mao">
      {eu.cartas.length > 0 && (
        <div className="minhas-cartas" role="group" aria-label="Suas cartas">
          {eu.cartas.map((carta) => (
            <Carta key={carta.id} face={carta.face} conta={contam.has(carta.id)} />
          ))}
        </div>
      )}
      <p className="minhas-fichas">
        <Icones.fichas />
        <strong>{formatarFichas(eu.fichas)}</strong>
        <span>fichas</span>
      </p>
    </div>
  );
}
