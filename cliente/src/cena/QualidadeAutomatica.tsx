import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';

/** Tela pequena mostra a mesma nitidez com menos pontos. */
const NITIDEZ_NO_CELULAR = 1.6;
const NITIDEZ_NO_COMPUTADOR = 2;

export function nitidezInicial(): number {
  const eCelular = Math.min(window.innerWidth, window.innerHeight) < 600;
  return Math.min(window.devicePixelRatio, eCelular ? NITIDEZ_NO_CELULAR : NITIDEZ_NO_COMPUTADOR);
}

/** Cada degrau troca um pouco de nitidez por fluidez; o último também corre a 30 quadros, sempre iguais. */
const DEGRAUS = [
  { nitidez: Infinity, quadrosPorSegundo: 60 },
  { nitidez: 1.25, quadrosPorSegundo: 60 },
  { nitidez: 1, quadrosPorSegundo: 60 },
  { nitidez: 0.8, quadrosPorSegundo: 30 },
] as const;

const SEGUNDOS_DE_AQUECIMENTO = 3;
const SEGUNDOS_POR_MEDICAO = 2;
/** Abaixo dos 30 de propósito: no modo de economia, o próprio celular segura o jogo em 30. */
const QUADROS_POR_SEGUNDO_ACEITAVEIS = 27;
const MEDICOES_RUINS_PARA_BAIXAR = 2;
/** Um quadro sozinho acima disso não é lentidão: a aba ficou escondida ou o celular travou por um instante. */
const PAUSA_EM_SEGUNDOS = 0.4;
/** A tela não avisa exatamente na hora; sem esta folga, um quadro sim e outro não seria pulado. */
const FOLGA_EM_MILISSEGUNDOS = 3;

/**
 * Marca o compasso do desenho. Telas de 90 e 120 quadros gastariam o dobro da bateria para
 * mostrar a mesma mesa, então o jogo para nos 60; em aparelho simples, ele baixa a nitidez
 * até ficar fluido.
 */
export function QualidadeAutomatica() {
  const avancar = useThree((estado) => estado.advance);
  const mudarNitidez = useThree((estado) => estado.setDpr);

  useEffect(() => {
    let degrau = 0;
    let ultimoQuadro = 0;
    let vinhaDePausa = false;
    let medicoesRuins = 0;
    const medicao = { aquecimento: 0, tempo: 0, quadros: 0 };

    const medir = (segundos: number) => {
      const foiPausa = segundos > PAUSA_EM_SEGUNDOS;
      const foiPausaSozinha = foiPausa && !vinhaDePausa;
      vinhaDePausa = foiPausa;
      if (foiPausaSozinha || degrau === DEGRAUS.length - 1) return;
      medicao.aquecimento += segundos;
      if (medicao.aquecimento < SEGUNDOS_DE_AQUECIMENTO) return;
      medicao.tempo += segundos;
      medicao.quadros++;
      if (medicao.tempo < SEGUNDOS_POR_MEDICAO) return;

      const estaLento = medicao.quadros / medicao.tempo < QUADROS_POR_SEGUNDO_ACEITAVEIS;
      medicoesRuins = estaLento ? medicoesRuins + 1 : 0;
      medicao.tempo = medicao.quadros = 0;
      if (medicoesRuins < MEDICOES_RUINS_PARA_BAIXAR) return;
      medicoesRuins = 0;
      degrau++;
      mudarNitidez(Math.min(nitidezInicial(), DEGRAUS[degrau]!.nitidez));
    };

    const aCadaQuadroDaTela = (agora: number) => {
      pedido = requestAnimationFrame(aCadaQuadroDaTela);
      if (agora - ultimoQuadro < 1000 / DEGRAUS[degrau]!.quadrosPorSegundo - FOLGA_EM_MILISSEGUNDOS) return;
      medir((agora - ultimoQuadro) / 1000);
      ultimoQuadro = agora;
      avancar(agora / 1000);
    };
    let pedido = requestAnimationFrame(aCadaQuadroDaTela);
    return () => cancelAnimationFrame(pedido);
  }, [avancar, mudarNitidez]);
  return null;
}
