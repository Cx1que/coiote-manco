import type { Olhar } from '@coiote/compartilhado';
import { Euler, Object3D, Quaternion, Vector3 } from 'three';
import type { Lugar } from '../disposicao';
import { aproximar, relogio } from '../tempo';
import type { Boneco, Expressao } from './Boneco';
import type { ControleDoPersonagem } from './ControleDoPersonagem';
import { Braco, type Transformacao } from './bracos';
import type { Lado } from './esqueleto';
import type { ObjetosDaMao } from './objetosDaMao';
import { ANIMACOES, MANIAS, misturarCorpo, novaPose, poseDeDescanso, type NomeDaAnimacao, type PoseDaMao } from './poses';

export interface ComoAnimar {
  dealer: boolean;
  /** Quem joga vê o próprio corpo de dentro: ele se mexe menos, para não tapar a visão. */
  primeiraPessoa: boolean;
  /** Parado, só respirando, para as fotos da interface. */
  retrato: boolean;
}

const SEGUNDOS_DE_ENTRADA = 0.24;
const SEGUNDOS_DE_SAIDA = 0.38;
/** O pescoço vira até aqui; o resto do giro é do tronco e dos olhos. */
const GIRO_MAXIMO_DA_CABECA = 1.3;
const SEGUNDOS_ENTRE_MANIAS = [9, 22] as const;

const angulos = new Euler();
const alvoLocal = new Vector3();
const pulsoDaAnimacao = new Vector3();
const giroAuxiliar = new Quaternion();

const novaTransformacao = (): Transformacao => ({ posicao: new Vector3(), giro: new Quaternion() });
const sortear = ([minimo, maximo]: readonly [number, number]) => minimo + Math.random() * (maximo - minimo);

interface MaoSuave {
  pulso: Vector3;
  dedos: Vector3;
  dorso: Vector3;
}

/** Junta descanso, gesto em curso e olhar, e mexe os ossos de um boneco a cada quadro. */
export class Animador {
  private readonly descanso = novaPose();
  private readonly gesto = novaPose();
  private readonly mistura = novaPose();
  private readonly corpo = novaPose();
  private readonly bracos: Record<Lado, Braco>;
  private readonly maos: Record<Lado, MaoSuave> = { E: novaMaoSuave(), D: novaMaoSuave() };
  readonly maoNoEspaco: Record<Lado, Transformacao> = { E: novaTransformacao(), D: novaTransformacao() };
  private readonly peito = novaTransformacao();
  private readonly cabeca = novaTransformacao();
  private readonly olharSuave: Olhar = { giro: 0, inclinacao: 0 };
  private readonly semente = Math.random() * 100;
  private readonly lugarDoChapeu: Vector3 | null;
  private mania: { nome: NomeDaAnimacao; inicio: number } | null = null;
  private proximaMania = relogio.agora() + sortear(SEGUNDOS_ENTRE_MANIAS);
  private proximaPiscada = 0;
  private desvioDosOlhos = { giro: 0, inclinacao: 0, ate: 0 };
  private primeiroQuadro = true;

  constructor(private readonly boneco: Boneco) {
    this.bracos = { E: new Braco(boneco, 'E'), D: new Braco(boneco, 'D') };
    this.lugarDoChapeu = boneco.chapeu?.position.clone() ?? null;
  }

  atualizar(controle: ControleDoPersonagem, lugar: Lugar, objetos: ObjetosDaMao, segundos: number, como: ComoAnimar): void {
    const agora = relogio.agora();
    const peso = this.calcularPose(controle, lugar, agora, como);

    // O primeiro quadro já aparece na pose certa, sem os braços virem voando; nas fotos, todos.
    const semPassagem = this.primeiroQuadro || como.retrato;
    const fracao = semPassagem ? 1 : 1 - Math.exp(-14 * segundos);
    misturarCorpo(this.mistura, this.descanso, 1);
    misturarCorpo(this.mistura, this.gesto, peso);
    misturarCorpo(this.corpo, this.mistura, fracao);
    const velocidadeDoOlhar = semPassagem ? 1000 : 7;
    this.olharSuave.giro = aproximar(this.olharSuave.giro, controle.olhar.giro, velocidadeDoOlhar, segundos);
    this.olharSuave.inclinacao = aproximar(this.olharSuave.inclinacao, controle.olhar.inclinacao, velocidadeDoOlhar, segundos);

    this.moverTroncoECabeca(como.primeiraPessoa ? 0.35 : 1);
    const segundosDosDedos = semPassagem ? 10 : segundos;
    this.moverMao('D', this.descanso.direita, this.gesto.direita, peso, fracao, segundosDosDedos);
    this.moverMao('E', this.descanso.esquerda, this.gesto.esquerda, peso, fracao, segundosDosDedos);
    objetos.acompanhar(peso > 0.5 ? this.gesto.naMao : 'nada', this.maoNoEspaco.D);
    this.moverRosto(controle, agora);
    this.primeiroQuadro = false;
  }

  // -------------------------------------------------------------------------
  // Qual pose
  // -------------------------------------------------------------------------

  /** Preenche descanso e gesto, e devolve quanto o gesto vale neste instante, de 0 a 1. */
  private calcularPose(controle: ControleDoPersonagem, lugar: Lugar, agora: number, como: ComoAnimar): number {
    poseDeDescanso(this.descanso, agora + this.semente, como.dealer);
    const emCurso = controle.animacao ?? this.escolherMania(agora, como);
    if (!emCurso) return 0;

    const { duracao, aplicar } = ANIMACOES[emCurso.nome];
    const tempo = agora - emCurso.inicio;
    if (tempo >= duracao) {
      if (emCurso === controle.animacao) controle.animacao = null;
      else this.mania = null;
      return 0;
    }
    const alvo = controle.animacao?.alvo ? this.levarParaOEspacoLocal(controle.animacao.alvo, lugar) : null;
    poseDeDescanso(this.gesto, agora + this.semente, como.dealer);
    aplicar(this.gesto, { tempo, alvo });
    const entrada = Math.min(SEGUNDOS_DE_ENTRADA, duracao * 0.3);
    const saida = Math.min(SEGUNDOS_DE_SAIDA, duracao * 0.3);
    return Math.min(1, tempo / entrada, (duracao - tempo) / saida);
  }

  /** De tempos em tempos a pessoa coça o queixo, mexe nas fichas ou dá um gole. */
  private escolherMania(agora: number, { dealer, primeiraPessoa, retrato }: ComoAnimar): { nome: NomeDaAnimacao; inicio: number } | null {
    if (this.mania || dealer || primeiraPessoa || retrato) return this.mania;
    if (agora < this.proximaMania) return null;
    this.proximaMania = agora + sortear(SEGUNDOS_ENTRE_MANIAS);
    const possiveis = MANIAS.filter((mania) => mania !== 'ajeitarOChapeu' || this.boneco.chapeu);
    this.mania = { nome: possiveis[Math.floor(Math.random() * possiveis.length)]!, inicio: agora };
    return this.mania;
  }

  private levarParaOEspacoLocal(pontoNaCena: Vector3, lugar: Lugar): Vector3 {
    alvoLocal.subVectors(pontoNaCena, lugar.posicao);
    return alvoLocal.applyAxisAngle(Object3D.DEFAULT_UP, -lugar.giro);
  }

  // -------------------------------------------------------------------------
  // Corpo
  // -------------------------------------------------------------------------

  private moverTroncoECabeca(quantoDoCorpo: number): void {
    const { ossos, repouso } = this.boneco;
    const { atencao, giroDaCabeca, inclinacaoDaCabeca, tomboDaCabeca, giroDoTronco, inclinacaoDoTronco, tomboDoTronco, subida } = this.corpo;
    const giroTotal = this.olharSuave.giro * atencao + giroDaCabeca;
    // Para olhar bem para o lado, o corpo acompanha um pouco a cabeça.
    const giroDoCorpo = (giroDoTronco + giroTotal * 0.2) * quantoDoCorpo;
    const inclinacao = inclinacaoDoTronco * quantoDoCorpo;

    ossos.tronco.quaternion.setFromEuler(angulos.set(inclinacao * 0.6, giroDoCorpo * 0.45, tomboDoTronco * 0.5, 'YXZ'));
    ossos.peito.quaternion.setFromEuler(angulos.set(inclinacao * 0.4, giroDoCorpo * 0.55, tomboDoTronco * 0.5, 'YXZ'));
    ossos.tronco.position.subVectors(repouso.tronco, repouso.quadril);
    ossos.tronco.position.y += subida;

    this.peito.giro.multiplyQuaternions(ossos.tronco.quaternion, ossos.peito.quaternion);
    this.peito.posicao.copy(ossos.peito.position).applyQuaternion(ossos.tronco.quaternion).add(repouso.tronco);
    this.peito.posicao.y += subida;

    // A cabeça olha para onde a pessoa quer, qualquer que seja a posição do tronco.
    this.cabeca.giro.setFromEuler(
      angulos.set(
        this.olharSuave.inclinacao * atencao + inclinacaoDaCabeca,
        Math.max(-GIRO_MAXIMO_DA_CABECA, Math.min(GIRO_MAXIMO_DA_CABECA, giroTotal)),
        tomboDaCabeca,
        'YXZ',
      ),
    );
    giroAuxiliar.copy(this.peito.giro).invert().multiply(this.cabeca.giro);
    ossos.pescoco.quaternion.identity().slerp(giroAuxiliar, 0.42);
    ossos.cabeca.quaternion.copy(ossos.pescoco.quaternion).invert().multiply(giroAuxiliar);

    const giroDoPescoco = giroAuxiliar.copy(this.peito.giro).multiply(ossos.pescoco.quaternion);
    this.cabeca.posicao.copy(ossos.cabeca.position).applyQuaternion(giroDoPescoco);
    this.cabeca.posicao.add(alvoLocal.copy(ossos.pescoco.position).applyQuaternion(this.peito.giro)).add(this.peito.posicao);

    const { chapeu } = this.boneco;
    if (chapeu && this.lugarDoChapeu) chapeu.position.copy(this.lugarDoChapeu).add(alvoLocal.set(0, 0.02, -0.004).multiplyScalar(this.corpo.chapeuLevantado));
  }

  private moverMao(lado: Lado, descanso: PoseDaMao, gesto: PoseDaMao, peso: number, fracao: number, segundos: number): void {
    const suave = this.maos[lado];
    alvoLocal.copy(descanso.dedos);
    pulsoDaAnimacao.copy(gesto.pulso);
    if (gesto.apoio === 'cabeca') {
      // Medida com a cabeça parada: acompanha a cabeça para onde ela for.
      pulsoDaAnimacao.sub(this.boneco.repouso.cabeca).applyQuaternion(this.cabeca.giro).add(this.cabeca.posicao);
    }
    // Um arco leve no caminho, para a mão não atravessar a mesa nem o peito.
    pulsoDaAnimacao.lerpVectors(descanso.pulso, pulsoDaAnimacao, peso);
    suave.pulso.lerp(pulsoDaAnimacao, fracao);
    suave.dedos.lerp(pulsoDaAnimacao.lerpVectors(descanso.dedos, gesto.dedos, peso), fracao);
    suave.dorso.lerp(pulsoDaAnimacao.lerpVectors(descanso.dorso, gesto.dorso, peso), fracao);
    this.bracos[lado].mover(this.peito, suave.pulso, suave.dedos, suave.dorso, peso > 0.45 ? gesto.formato : descanso.formato, segundos, this.maoNoEspaco[lado]);
  }

  // -------------------------------------------------------------------------
  // Rosto
  // -------------------------------------------------------------------------

  private moverRosto(controle: ControleDoPersonagem, agora: number): void {
    const rosto: Record<Expressao, number> = { ...this.corpo.rosto };
    if (agora < controle.falandoAte) rosto.abrir = Math.max(rosto.abrir, 0.35 + 0.35 * Math.sin(agora * 23) * Math.sin(agora * 7.3));
    rosto.piscar = Math.max(rosto.piscar, this.calcularPiscada(agora));
    this.boneco.expressar(rosto);
    this.boneco.sujar(controle.sujoDeTomateAte - agora);

    // Os olhos chegam antes da cabeça e nunca ficam totalmente parados.
    if (agora > this.desvioDosOlhos.ate) {
      this.desvioDosOlhos = { giro: (Math.random() - 0.5) * 0.16, inclinacao: (Math.random() - 0.5) * 0.08, ate: agora + 0.6 + Math.random() * 2.2 };
    }
    const giro = limitar(controle.olhar.giro - this.olharSuave.giro, 0.4) + this.desvioDosOlhos.giro;
    const inclinacao = limitar(controle.olhar.inclinacao - this.olharSuave.inclinacao, 0.25) + this.desvioDosOlhos.inclinacao;
    this.boneco.ossos.olhoE.quaternion.setFromEuler(angulos.set(inclinacao, giro, 0, 'YXZ'));
    this.boneco.ossos.olhoD.quaternion.copy(this.boneco.ossos.olhoE.quaternion);
  }

  /** Fecha rápido e abre um pouco mais devagar. */
  private calcularPiscada(agora: number): number {
    const tempo = agora - this.proximaPiscada;
    if (tempo > 0.24) this.proximaPiscada = agora + 1.6 + Math.random() * 4.2;
    if (tempo < 0 || tempo > 0.24) return 0;
    return tempo < 0.08 ? tempo / 0.08 : 1 - (tempo - 0.08) / 0.16;
  }
}

function novaMaoSuave(): MaoSuave {
  return { pulso: new Vector3(), dedos: new Vector3(0, 0, 1), dorso: new Vector3(0, 1, 0) };
}

const limitar = (valor: number, limite: number) => Math.max(-limite, Math.min(limite, valor));

