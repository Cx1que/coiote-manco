import { useEffect, useState } from 'react';

/** Espera uma parte da cena ficar pronta. Enquanto ela não chega, devolve null. */
export function usePronto<Parte>(preparar: () => Promise<Parte>): Parte | null {
  const [parte, setParte] = useState<Parte | null>(null);
  useEffect(() => {
    let aindaInteressa = true;
    preparar().then(
      (pronta) => {
        if (aindaInteressa) setParte(() => pronta);
      },
      (erro: unknown) => console.error('Não foi possível montar uma parte da cena.', erro),
    );
    return () => {
      aindaInteressa = false;
    };
  }, [preparar]);
  return parte;
}
