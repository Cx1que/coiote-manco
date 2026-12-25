import { corda, gaita, piano } from './instrumentos';

/**
 * Balada do Coiote Manco: valsa lenta composta para o jogo e gerada nota por nota. Violão de
 * aço, contrabaixo, gaita na primeira volta, piano de saloon na segunda e a lareira estalando.
 * Sai pronta em um trecho que emenda no próprio começo.
 */

const COMPASSOS_POR_MINUTO = 27;
/** Compasso de seis por oito. */
const PARTES_POR_COMPASSO = 6;
const SEGUNDOS_POR_PARTE = 60 / COMPASSOS_POR_MINUTO / PARTES_POR_COMPASSO;

interface Acorde {
  baixo: number;
  notas: readonly [number, number, number, number];
}

const ACORDES = {
  laMenor: { baixo: 45, notas: [52, 57, 60, 64] },
  fa: { baixo: 41, notas: [53, 57, 60, 65] },
  do: { baixo: 48, notas: [52, 55, 60, 64] },
  sol: { baixo: 43, notas: [50, 55, 59, 62] },
  reMenor: { baixo: 50, notas: [53, 57, 62, 65] },
  miSete: { baixo: 40, notas: [52, 56, 59, 62] },
} satisfies Record<string, Acorde>;

const HARMONIA: readonly Acorde[] = [
  ACORDES.laMenor, ACORDES.laMenor, ACORDES.fa, ACORDES.do,
  ACORDES.reMenor, ACORDES.laMenor, ACORDES.miSete, ACORDES.laMenor,
  ACORDES.laMenor, ACORDES.sol, ACORDES.fa, ACORDES.do,
  ACORDES.reMenor, ACORDES.laMenor, ACORDES.miSete, ACORDES.laMenor,
];

type Frase = readonly (readonly [parte: number, duracao: number, nota: number])[];

const CANTO_DA_GAITA: readonly Frase[] = [
  [], [[3, 1, 69], [4, 1, 72], [5, 1, 74]],
  [[0, 4, 76], [4, 1, 74], [5, 1, 72]], [[0, 3, 72], [3, 3, 67]],
  [[1, 1, 69], [2, 1, 72], [3, 3, 74]], [[0, 5, 72]],
  [[0, 2, 71], [2, 1, 72], [3, 3, 71]], [[0, 5, 69]],
  [], [[3, 1, 74], [4, 1, 76], [5, 1, 79]],
  [[0, 3, 81], [3, 3, 77]], [[0, 5, 76]],
  [[1, 1, 77], [2, 1, 76], [3, 3, 74]], [[0, 2, 76], [2, 1, 74], [3, 3, 72]],
  [[0, 3, 71], [3, 3, 68]], [[0, 6, 69]],
];

const CANTO_DO_PIANO: readonly Frase[] = [
  [[0, 2, 76], [2, 1, 72], [3, 2, 69], [5, 1, 71]], [[0, 3, 72], [3, 3, 69]],
  [[0, 2, 77], [2, 1, 76], [3, 3, 72]], [[0, 2, 76], [2, 1, 74], [3, 3, 72]],
  [[0, 2, 74], [2, 1, 77], [3, 2, 81], [5, 1, 79]], [[0, 3, 76], [3, 3, 72]],
  [[0, 2, 71], [2, 1, 74], [3, 2, 76], [5, 1, 74]], [[0, 5, 72]],
  [[1, 1, 69], [2, 1, 72], [3, 3, 76]], [[0, 2, 79], [2, 1, 77], [3, 3, 74]],
  [[0, 2, 77], [2, 1, 76], [3, 3, 72]], [[0, 3, 79], [3, 3, 76]],
  [[0, 2, 74], [2, 1, 76], [3, 3, 77]], [[0, 2, 76], [2, 1, 72], [3, 3, 69]],
  [[0, 2, 71], [2, 1, 72], [3, 2, 74], [5, 1, 71]], [[0, 5, 69]],
];

/** Desenho dos dedos: em cada parte do compasso, qual corda do acorde soa. */
const DEDILHADOS = [
  [0, 1, 2, 3, 2, 1],
  [0, 2, 3, 1, 3, 2],
] as const;

/** Um pouco abaixo do normal: gasta menos memória, e a gravação velha combina com o saloon. */
const AMOSTRAS_POR_SEGUNDO = 32000;

export async function criarMusica(): Promise<AudioBuffer> {
  const compassos = HARMONIA.length * 2;
  const quantidadeDeAmostras = Math.round(compassos * PARTES_POR_COMPASSO * SEGUNDOS_POR_PARTE * AMOSTRAS_POR_SEGUNDO);
  const musica = new AudioBuffer({ numberOfChannels: 2, length: quantidadeDeAmostras, sampleRate: AMOSTRAS_POR_SEGUNDO });
  const canais = [musica.getChannelData(0), musica.getChannelData(1)] as const;

  /** Soma um som ao trecho; o que passa do fim volta para o começo, e o laço não dá estalo. */
  const somar = (amostras: Float32Array, segundo: number, volume: number, lado: number) => {
    const primeiraAmostra = Math.max(0, Math.round(segundo * AMOSTRAS_POR_SEGUNDO));
    const volumes = [volume * Math.min(1, 1 - lado), volume * Math.min(1, 1 + lado)] as const;
    for (let indice = 0; indice < amostras.length; indice++) {
      const posicao = (primeiraAmostra + indice) % quantidadeDeAmostras;
      canais[0][posicao]! += amostras[indice]! * volumes[0];
      canais[1][posicao]! += amostras[indice]! * volumes[1];
    }
  };
  const cordasProntas = new Map<string, Float32Array>();
  const tocarCorda = (nota: number, segundos: number, brilho: number): Float32Array => {
    const chave = `${nota},${brilho}`;
    let pronta = cordasProntas.get(chave);
    if (!pronta) cordasProntas.set(chave, (pronta = corda(nota, segundos, AMOSTRAS_POR_SEGUNDO, brilho)));
    return pronta;
  };
  /** Ninguém toca como um relógio. */
  const atrasoDaMao = () => Math.random() * 0.018;

  for (let compasso = 0; compasso < compassos; compasso++) {
    // Respira entre os compassos para a tela não travar enquanto a música é montada.
    await new Promise((continuar) => setTimeout(continuar, 0));
    const naHarmonia = compasso % HARMONIA.length;
    const temGaita = compasso < HARMONIA.length;
    const { baixo, notas } = HARMONIA[naHarmonia]!;
    const segundoDaParte = (parte: number) => (compasso * PARTES_POR_COMPASSO + parte) * SEGUNDOS_POR_PARTE;

    somar(tocarCorda(baixo, 2.6, 0.32), segundoDaParte(0), 0.42, 0.05);
    if (compasso % 2 === 1) somar(tocarCorda(baixo + 7 > 52 ? baixo - 5 : baixo + 7, 2.6, 0.32), segundoDaParte(3), 0.26, 0.05);
    DEDILHADOS[compasso % 2]!.forEach((qualCorda, parte) => {
      const acento = parte === 0 ? 1 : parte === 3 ? 0.85 : 0.62;
      somar(tocarCorda(notas[qualCorda]!, 1.9, 0.62), segundoDaParte(parte) + atrasoDaMao(), 0.2 * acento, -0.38);
    });
    for (const [parte, duracao, nota] of (temGaita ? CANTO_DA_GAITA : CANTO_DO_PIANO)[naHarmonia]!) {
      const segundos = duracao * SEGUNDOS_POR_PARTE;
      if (temGaita) somar(gaita(nota, segundos * 0.94, AMOSTRAS_POR_SEGUNDO), segundoDaParte(parte) + atrasoDaMao(), 0.1, 0.3);
      else somar(piano(nota, Math.max(1, segundos * 1.5), AMOSTRAS_POR_SEGUNDO), segundoDaParte(parte) + atrasoDaMao(), 0.17, 0.42);
    }
  }
  for (const canal of canais) await ecoarNoSaloon(canal);
  estalarALareira(somar, quantidadeDeAmostras / AMOSTRAS_POR_SEGUNDO);
  return musica;
}

/** Eco de sala de madeira: poucas voltas curtas, que perdem o agudo a cada batida na parede. */
async function ecoarNoSaloon(canal: Float32Array): Promise<void> {
  const voltas = [0.0297, 0.0371, 0.0411, 0.0437].map((segundos) => ({ linha: new Float32Array(Math.round(segundos * AMOSTRAS_POR_SEGUNDO)), posicao: 0, abafado: 0 }));
  const amostrasPorPausa = AMOSTRAS_POR_SEGUNDO * 12;
  // A segunda passada começa com o eco do fim ainda no ar, e o laço emenda.
  for (const grava of [false, true]) {
    const inicio = grava ? 0 : Math.max(0, canal.length - AMOSTRAS_POR_SEGUNDO * 2);
    for (let indice = inicio; indice < canal.length; indice++) {
      if (indice % amostrasPorPausa === 0) await new Promise((continuar) => setTimeout(continuar, 0));
      const seco = canal[indice]!;
      let eco = 0;
      for (const volta of voltas) {
        const saida = volta.linha[volta.posicao]!;
        volta.abafado += (saida - volta.abafado) * 0.42;
        volta.linha[volta.posicao] = seco + volta.abafado * 0.77;
        volta.posicao = (volta.posicao + 1) % volta.linha.length;
        eco += saida;
      }
      if (grava) canal[indice] = seco * 0.86 + eco * 0.085;
    }
  }
}

function estalarALareira(somar: (amostras: Float32Array, segundo: number, volume: number, lado: number) => void, segundosDaMusica: number): void {
  const estalo = () => {
    const amostras = new Float32Array(Math.round(0.03 * AMOSTRAS_POR_SEGUNDO));
    const queda = 260 + Math.random() * 700;
    let anterior = 0;
    for (let indice = 0; indice < amostras.length; indice++) {
      anterior += (Math.random() * 2 - 1 - anterior) * 0.55;
      amostras[indice] = anterior * Math.exp((-indice / AMOSTRAS_POR_SEGUNDO) * queda);
    }
    return amostras;
  };
  for (let segundo = 0; segundo < segundosDaMusica; segundo += 0.05 + Math.random() * 0.5) {
    somar(estalo(), segundo, 0.03 + Math.random() ** 3 * 0.2, (Math.random() - 0.5) * 0.9);
  }
}
