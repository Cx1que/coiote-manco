/** Notas em números MIDI: 60 é o dó central. */
const frequenciaDaNota = (nota: number): number => 440 * 2 ** ((nota - 69) / 12);

const DOIS_PI = Math.PI * 2;

/**
 * Corda de aço dedilhada (Karplus-Strong): um ruído curto que circula e vai amaciando.
 * O brilho vai de 0, abafada, a 1, estalada.
 */
export function corda(nota: number, segundos: number, amostrasPorSegundo: number, brilho = 0.5): Float32Array {
  const periodo = amostrasPorSegundo / frequenciaDaNota(nota);
  const tamanho = Math.max(2, Math.floor(periodo - 0.5));
  // A sobra do período afina a corda: sem ela, as notas agudas sairiam altas.
  const sobra = periodo - 0.5 - tamanho;
  const volta = new Float32Array(tamanho);
  let anterior = 0;
  for (let indice = 0; indice < tamanho; indice++) {
    anterior += (Math.random() * 2 - 1 - anterior) * (0.25 + 0.7 * brilho);
    volta[indice] = anterior;
  }
  // Sem centralizar o ruído em zero, cada nota deixaria um tranco grave na caixa de som.
  const media = volta.reduce((soma, amostra) => soma + amostra, 0) / tamanho;
  for (let indice = 0; indice < tamanho; indice++) volta[indice]! -= media;
  const amostras = new Float32Array(Math.round(segundos * amostrasPorSegundo));
  const perda = 0.5 ** (1 / (frequenciaDaNota(nota) * (0.55 + 1.1 * brilho)));
  let posicao = 0;
  let ultima = 0;
  let suaveAnterior = 0;
  for (let indice = 0; indice < amostras.length; indice++) {
    const atual = volta[posicao]!;
    const suave = (atual + ultima) * 0.5 * perda;
    ultima = atual;
    const afinada = suave * (1 - sobra) + suaveAnterior * sobra;
    suaveAnterior = suave;
    volta[posicao] = afinada;
    posicao = (posicao + 1) % tamanho;
    const fimSuave = Math.min(1, (amostras.length - indice) / (amostrasPorSegundo * 0.06));
    amostras[indice] = atual * fimSuave;
  }
  return amostras;
}

/** Gaita de boca: palhetas ricas em harmônicos, ataque preguiçoso e o tremor das mãos. */
export function gaita(nota: number, segundos: number, amostrasPorSegundo: number): Float32Array {
  const amostras = new Float32Array(Math.round((segundos + 0.18) * amostrasPorSegundo));
  const forcas = [1, 0.62, 0.74, 0.36, 0.42, 0.2, 0.16, 0.09];
  const frequencia = frequenciaDaNota(nota);
  let fase = 0;
  for (let indice = 0; indice < amostras.length; indice++) {
    const tempo = indice / amostrasPorSegundo;
    // A nota nasce um pouco baixa e sobe até o lugar.
    const subida = 1 - 0.022 * Math.exp(-tempo * 14);
    const vibrato = 1 + 0.004 * Math.sin(DOIS_PI * 5.1 * tempo) * Math.min(1, tempo * 2);
    fase += (DOIS_PI * frequencia * subida * vibrato) / amostrasPorSegundo;
    let som = 0;
    for (let harmonico = 0; harmonico < forcas.length; harmonico++) som += forcas[harmonico]! * Math.sin(fase * (harmonico + 1) + harmonico * 0.7);
    const tremor = 1 - 0.24 * (0.5 + 0.5 * Math.sin(DOIS_PI * 5.1 * tempo)) * Math.min(1, tempo * 1.6);
    const envelope = Math.min(1, tempo / 0.07) * Math.min(1, Math.max(0, (segundos + 0.18 - tempo) / 0.18));
    amostras[indice] = som * tremor * envelope * (1 + (Math.random() - 0.5) * 0.06) * 0.3;
  }
  return amostras;
}

/** Piano de saloon: as três cordas de cada nota já não concordam entre si. */
export function piano(nota: number, segundos: number, amostrasPorSegundo: number): Float32Array {
  const amostras = new Float32Array(Math.round(segundos * amostrasPorSegundo));
  const frequencia = frequenciaDaNota(nota);
  const desafinacoes = [-0.0052, 0.0006, 0.0049];
  for (let harmonico = 1; harmonico <= 7; harmonico++) {
    const forca = [1, 0.7, 0.45, 0.34, 0.2, 0.14, 0.1][harmonico - 1]!;
    const queda = 1.5 + harmonico * 0.75 + (nota - 48) * 0.035;
    for (const desafinacao of desafinacoes) {
      const passo = (DOIS_PI * frequencia * harmonico * (1 + desafinacao) * Math.sqrt(1 + 0.0004 * harmonico * harmonico)) / amostrasPorSegundo;
      const fase = harmonico * 1.3 + desafinacao * 900;
      for (let indice = 0; indice < amostras.length; indice++) {
        const tempo = indice / amostrasPorSegundo;
        amostras[indice]! += forca * Math.sin(fase + passo * indice) * Math.exp(-tempo * queda);
      }
    }
  }
  for (let indice = 0; indice < amostras.length; indice++) {
    const tempo = indice / amostrasPorSegundo;
    const martelo = (Math.random() - 0.5) * Math.exp(-tempo * 240) * 1.6;
    amostras[indice] = (amostras[indice]! * 0.16 + martelo * 0.2) * Math.min(1, tempo / 0.002) * Math.min(1, (segundos - tempo) / 0.05);
  }
  return amostras;
}
