import type { MesaPublica } from '@coiote/compartilhado';
import { useCallback, useEffect, useRef, useState } from 'react';

const MILISSEGUNDOS_DO_RECADO = 4000;
const RECADOS_POR_VEZ = 3;

export interface Recado {
  id: number;
  texto: string;
}

/** Avisos curtos de quem chega e quem sai: a pessoa pode estar olhando para o outro lado. */
export function Recados({ recados }: { recados: readonly Recado[] }) {
  return (
    <ul className="recados" role="status">
      {recados.map(({ id, texto }) => (
        <li key={id}>{texto}</li>
      ))}
    </ul>
  );
}

export function useRecados(mesa: MesaPublica | null, meuId: string | null) {
  const [recados, setRecados] = useState<readonly Recado[]>([]);
  const mesaAnterior = useRef<{ mesa: MesaPublica; meuId: string | null } | null>(null);

  const mandarRecado = useCallback((texto: string) => {
    const recado: Recado = { id: Math.random(), texto };
    setRecados((atuais) => [...atuais, recado].slice(-RECADOS_POR_VEZ));
    window.setTimeout(() => setRecados((atuais) => atuais.filter((atual) => atual.id !== recado.id)), MILISSEGUNDOS_DO_RECADO);
  }, []);

  useEffect(() => {
    const antes = mesaAnterior.current;
    mesaAnterior.current = mesa && { mesa, meuId };
    // Quando acabo de sentar, todo mundo é novidade; só conto o que muda dali em diante.
    if (!mesa || !meuId || antes?.meuId !== meuId) return;
    descreverMudancas(antes.mesa, mesa).forEach(mandarRecado);
  }, [mesa, meuId, mandarRecado]);

  return { recados, mandarRecado };
}

function descreverMudancas(antes: MesaPublica, agora: MesaPublica): string[] {
  const chegadasEQuedas = agora.jogadores.flatMap(({ id, nome, conectado }) => {
    const anterior = antes.jogadores.find((jogador) => jogador.id === id);
    if (!anterior) return [`${nome} chegou`];
    if (anterior.conectado === conectado) return [];
    return [conectado ? `${nome} voltou` : `${nome} caiu`];
  });
  const saidas = antes.jogadores
    .filter(({ id }) => !agora.jogadores.some((jogador) => jogador.id === id))
    .map(({ nome }) => `${nome} foi embora`);
  return [...chegadasEQuedas, ...saidas];
}
