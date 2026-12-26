import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect } from 'react';
import { carregarTextura } from '../recursos/recursos';
import { relogio } from '../tempo';
import { usePronto } from '../usePronto';
import { montarSaloon } from './montarSaloon';

export function Saloon({ movimentoReduzido, aoFicarPronto }: { movimentoReduzido: boolean; aoFicarPronto: () => void }) {
  const saloon = usePronto(useCallback(async () => montarSaloon(await carregarTextura('placas.webp')), []));

  useEffect(() => {
    if (saloon) aoFicarPronto();
  }, [saloon, aoFicarPronto]);

  useFrame(() => {
    if (!movimentoReduzido) saloon?.atualizar(relogio.agora() % 3600);
  });
  return saloon && <primitive object={saloon.grupo} />;
}
