import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { relogio } from '../tempo';
import { usePronto } from '../usePronto';
import { fotografarAmbiente, montarSaloon } from './montarSaloon';

/** Luz que volta das paredes para os rostos e os metais. */
const CLARIDADE_DO_AMBIENTE = 1.5;

export function Saloon({ movimentoReduzido, aoFicarPronto }: { movimentoReduzido: boolean; aoFicarPronto: () => void }) {
  const saloon = usePronto(montarSaloon);
  const maquina = useThree((estado) => estado.gl);
  const cena = useThree((estado) => estado.scene);

  useEffect(() => {
    if (!saloon) return;
    const ambiente = fotografarAmbiente(maquina, saloon);
    cena.environment = ambiente;
    cena.environmentIntensity = CLARIDADE_DO_AMBIENTE;
    aoFicarPronto();
    return () => {
      cena.environment = null;
      ambiente.dispose();
    };
  }, [saloon, maquina, cena, aoFicarPronto]);

  useFrame(() => {
    if (!movimentoReduzido) saloon?.atualizar(relogio.agora() % 3600);
  });
  return saloon && <primitive object={saloon.grupo} />;
}
