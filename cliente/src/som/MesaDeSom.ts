import { corda } from './instrumentos';
import { criarMusica } from './musica';

export type NomeDoSom =
  | 'carta'
  | 'ficha'
  | 'allIn'
  | 'toque'
  | 'palmas'
  | 'pancada'
  | 'timTim'
  | 'arremesso'
  | 'tomatada'
  | 'suaVez'
  | 'ganhou'
  | 'perdeu';

interface Nota {
  frequencia: number;
  inicio: number;
  duracao: number;
  volume: number;
  forma?: OscillatorType;
  /** Quando existe, a nota escorrega até esta frequência. */
  frequenciaFinal?: number;
}

interface Chiado {
  inicio: number;
  duracao: number;
  volume: number;
  frequencia: number;
  /** Quanto maior, mais estreito e "afinado" fica o ruído. */
  foco?: number;
  tipo?: BiquadFilterType;
}

const VOLUME_DA_MUSICA = 0.7;
const VOLUME_DOS_EFEITOS = 0.75;

/** Todos os sons são criados na hora pelo navegador; não há nenhum arquivo de áudio. */
export class MesaDeSom {
  private contexto: AudioContext | null = null;
  private saidaDosEfeitos: GainNode | null = null;
  private saidaDaMusica: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  private readonly cordasProntas = new Map<number, AudioBuffer>();
  private efeitosLigados = true;
  private musicaLigada = true;

  /** Precisa ser chamado dentro de um clique: antes disso o navegador não deixa sair som. */
  ligar(): void {
    if (this.contexto) {
      void this.contexto.resume();
      return;
    }
    try {
      this.contexto = new AudioContext();
    } catch {
      return;
    }
    const compressor = this.contexto.createDynamicsCompressor();
    compressor.connect(this.contexto.destination);
    this.saidaDosEfeitos = this.criarSaida(compressor, this.efeitosLigados ? VOLUME_DOS_EFEITOS : 0);
    this.saidaDaMusica = this.criarSaida(compressor, 0);
    this.ruido = criarRuido(this.contexto);
    void this.comecarMusica();
  }

  definirEfeitos(ligados: boolean): void {
    this.efeitosLigados = ligados;
    this.ajustarVolume(this.saidaDosEfeitos, ligados ? VOLUME_DOS_EFEITOS : 0);
  }

  definirMusica(ligada: boolean): void {
    this.musicaLigada = ligada;
    this.ajustarVolume(this.saidaDaMusica, ligada ? VOLUME_DA_MUSICA : 0);
  }

  tocar(nome: NomeDoSom): void {
    if (!this.contexto || this.contexto.state !== 'running' || !this.efeitosLigados) return;
    RECEITAS[nome](this);
  }

  nota({ frequencia, inicio, duracao, volume, forma = 'sine', frequenciaFinal }: Nota): void {
    const contexto = this.contexto!;
    const comeco = contexto.currentTime + inicio;
    const oscilador = contexto.createOscillator();
    const envelope = contexto.createGain();
    oscilador.type = forma;
    oscilador.frequency.setValueAtTime(frequencia, comeco);
    if (frequenciaFinal) oscilador.frequency.exponentialRampToValueAtTime(frequenciaFinal, comeco + duracao);
    envelope.gain.setValueAtTime(0, comeco);
    envelope.gain.linearRampToValueAtTime(volume, comeco + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0008, comeco + duracao);
    oscilador.connect(envelope).connect(this.saidaDosEfeitos!);
    oscilador.start(comeco);
    oscilador.stop(comeco + duracao + 0.02);
  }

  chiado({ inicio, duracao, volume, frequencia, foco = 1, tipo = 'bandpass' }: Chiado): void {
    const contexto = this.contexto!;
    const comeco = contexto.currentTime + inicio;
    const fonte = contexto.createBufferSource();
    const filtro = contexto.createBiquadFilter();
    const envelope = contexto.createGain();
    fonte.buffer = this.ruido;
    filtro.type = tipo;
    filtro.frequency.value = frequencia;
    filtro.Q.value = foco;
    envelope.gain.setValueAtTime(0, comeco);
    envelope.gain.linearRampToValueAtTime(volume, comeco + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0008, comeco + duracao);
    fonte.connect(filtro).connect(envelope).connect(this.saidaDosEfeitos!);
    fonte.start(comeco, Math.random() * 0.5, duracao + 0.05);
  }

  /** Uma nota de violão. O volume cai sozinho, como na corda de verdade. */
  corda(nota: number, inicio: number, volume: number): void {
    const contexto = this.contexto!;
    let pronta = this.cordasProntas.get(nota);
    if (!pronta) {
      const amostras = corda(nota, 1.8, contexto.sampleRate, 0.7);
      pronta = contexto.createBuffer(1, amostras.length, contexto.sampleRate);
      pronta.getChannelData(0).set(amostras);
      this.cordasProntas.set(nota, pronta);
    }
    const fonte = contexto.createBufferSource();
    const ganho = contexto.createGain();
    fonte.buffer = pronta;
    ganho.gain.value = volume;
    fonte.connect(ganho).connect(this.saidaDosEfeitos!);
    fonte.start(contexto.currentTime + inicio);
  }

  private criarSaida(destino: AudioNode, volume: number): GainNode {
    const saida = this.contexto!.createGain();
    saida.gain.value = volume;
    saida.connect(destino);
    return saida;
  }

  private ajustarVolume(saida: GainNode | null, volume: number): void {
    if (!saida || !this.contexto) return;
    saida.gain.setTargetAtTime(volume, this.contexto.currentTime, 0.12);
  }

  private async comecarMusica(): Promise<void> {
    const contexto = this.contexto!;
    const musica = await criarMusica();
    const fonte = contexto.createBufferSource();
    fonte.buffer = musica;
    fonte.loop = true;
    fonte.connect(this.saidaDaMusica!);
    fonte.start();
    this.definirMusica(this.musicaLigada);
  }
}

function criarRuido(contexto: AudioContext): AudioBuffer {
  const ruido = contexto.createBuffer(1, contexto.sampleRate, contexto.sampleRate);
  const amostras = ruido.getChannelData(0);
  for (let indice = 0; indice < amostras.length; indice++) amostras[indice] = Math.random() * 2 - 1;
  return ruido;
}

/** Barro batendo em barro: um clique seco, com pouca nota. */
function baterFicha(som: MesaDeSom, inicio: number, volume: number): void {
  const altura = 1900 + Math.random() * 900;
  som.nota({ frequencia: altura, inicio, duracao: 0.045, volume: volume * 0.5, forma: 'triangle' });
  som.chiado({ inicio, duracao: 0.03, volume, frequencia: altura * 1.5, foco: 2.2 });
}

/** Os nós dos dedos na madeira. */
function baterNaMadeira(som: MesaDeSom, inicio: number, volume: number): void {
  som.nota({ frequencia: 210, frequenciaFinal: 120, inicio, duracao: 0.085, volume });
  som.chiado({ inicio, duracao: 0.03, volume: volume * 0.6, frequencia: 900, foco: 1.1 });
}

const RECEITAS: Record<NomeDoSom, (som: MesaDeSom) => void> = {
  carta(som) {
    som.chiado({ inicio: 0, duracao: 0.09, volume: 0.28, frequencia: 3400, foco: 0.8 });
    som.chiado({ inicio: 0.27, duracao: 0.05, volume: 0.2, frequencia: 1400, foco: 1.2 });
  },
  ficha(som) {
    [0, 0.05, 0.115, 0.15].forEach((inicio) => baterFicha(som, inicio, 0.16));
  },
  allIn(som) {
    for (let ficha = 0; ficha < 16; ficha++) baterFicha(som, ficha * 0.034 + Math.random() * 0.03, 0.2 - ficha * 0.008);
    baterNaMadeira(som, 0.02, 0.3);
  },
  toque(som) {
    baterNaMadeira(som, 0, 0.42);
  },
  palmas(som) {
    for (let palma = 0; palma < 9; palma++) {
      const inicio = palma * 0.29 + Math.random() * 0.03;
      som.chiado({ inicio, duracao: 0.07, volume: 0.32, frequencia: 1250, foco: 1.4 });
    }
  },
  pancada(som) {
    som.nota({ frequencia: 130, frequenciaFinal: 46, inicio: 0, duracao: 0.24, volume: 0.7 });
    som.chiado({ inicio: 0, duracao: 0.08, volume: 0.35, frequencia: 420, foco: 0.7 });
    [0.03, 0.07, 0.1].forEach((inicio) => baterFicha(som, inicio, 0.06));
  },
  timTim(som) {
    [2093, 3136, 4699, 6270].forEach((frequencia, indice) => {
      som.nota({ frequencia, inicio: 0, duracao: 0.85 - indice * 0.13, volume: 0.1 / (indice + 1) });
    });
  },
  arremesso(som) {
    som.chiado({ inicio: 0, duracao: 0.3, volume: 0.45, frequencia: 800, foco: 0.9 });
  },
  tomatada(som) {
    som.chiado({ inicio: 0, duracao: 0.17, volume: 0.7, frequencia: 620, foco: 0.6, tipo: 'lowpass' });
    som.nota({ frequencia: 260, frequenciaFinal: 70, inicio: 0, duracao: 0.16, volume: 0.42 });
    som.chiado({ inicio: 0.1, duracao: 0.22, volume: 0.18, frequencia: 1700, foco: 1.6 });
  },
  suaVez(som) {
    som.corda(64, 0, 0.32);
    som.corda(69, 0.13, 0.36);
  },
  ganhou(som) {
    [57, 60, 64, 69, 72, 76].forEach((nota, indice) => som.corda(nota, indice * 0.09, 0.3));
  },
  perdeu(som) {
    [64, 62, 60, 57].forEach((nota, indice) => som.corda(nota, indice * 0.24, 0.3));
  },
};
