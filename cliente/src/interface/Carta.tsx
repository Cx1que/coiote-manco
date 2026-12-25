import type { CartaNaMesa } from '@coiote/compartilhado';
import { estiloDaCarta } from '../cena/folhaDoBaralho';
import { nomeDaCarta } from './textos';

interface PropriedadesDaCarta {
  face: CartaNaMesa['face'];
  /** Faz parte da combinação. */
  conta?: boolean;
  /** Existe na mão, mas não ajuda. */
  sobra?: boolean;
}

/** Uma carta do baralho da casa desenhada na interface. O tamanho vem de quem usa. */
export function Carta({ face, conta = false, sobra = false }: PropriedadesDaCarta) {
  return <span className="carta" role="img" aria-label={nomeDaCarta(face)} data-conta={conta} data-sobra={sobra} style={estiloDaCarta(face)} />;
}
