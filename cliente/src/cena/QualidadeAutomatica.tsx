import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';

const SEGUNDOS_DE_AQUECIMENTO = 4;
const SEGUNDOS_POR_MEDICAO = 2.5;
/** Abaixo dos 30 de propósito: no modo de economia, o próprio celular segura o jogo em 30. */
const QUADROS_POR_SEGUNDO_ACEITAVEIS = 27;
const MEDICOES_RUINS_PARA_BAIXAR = 2;
/** Um quadro sozinho acima disso não é lentidão: a aba ficou escondida ou o celular travou por um instante. */
const PAUSA_EM_SEGUNDOS = 0.4;

/** Em aparelho mais simples, baixa a nitidez e, por último, desliga as sombras. */
export function QualidadeAutomatica({ aoDesligarSombras }: { aoDesligarSombras: () => void }) {
  const mudarNitidez = useThree((estado) => estado.setDpr);
  const medicao = useRef({ aquecimento: 0, tempo: 0, quadros: 0, medicoesRuins: 0, nivel: 0, vinhaDePausa: false });

  useFrame((estado, segundos) => {
    const atual = medicao.current;
    const foiPausa = segundos > PAUSA_EM_SEGUNDOS;
    const foiPausaSozinha = foiPausa && !atual.vinhaDePausa;
    atual.vinhaDePausa = foiPausa;
    if (foiPausaSozinha || atual.nivel === 3) return;
    atual.aquecimento += segundos;
    if (atual.aquecimento < SEGUNDOS_DE_AQUECIMENTO) return;

    atual.tempo += segundos;
    atual.quadros++;
    if (atual.tempo < SEGUNDOS_POR_MEDICAO) return;
    const estaLento = atual.quadros / atual.tempo < QUADROS_POR_SEGUNDO_ACEITAVEIS;
    atual.medicoesRuins = estaLento ? atual.medicoesRuins + 1 : 0;
    atual.tempo = 0;
    atual.quadros = 0;
    if (atual.medicoesRuins < MEDICOES_RUINS_PARA_BAIXAR) return;

    atual.medicoesRuins = 0;
    atual.nivel++;
    if (atual.nivel === 1) mudarNitidez(Math.min(1.25, estado.viewport.dpr));
    if (atual.nivel === 2) mudarNitidez(Math.min(0.9, estado.viewport.dpr));
    if (atual.nivel === 3) aoDesligarSombras();
  });
  return null;
}
