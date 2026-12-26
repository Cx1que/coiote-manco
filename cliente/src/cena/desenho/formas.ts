import {
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';

export type Trio = readonly [number, number, number];

/** Formas simples, com poucos triângulos: é delas que tudo no jogo é feito. */

export function esfera(raio: number, divisoes = 12): BufferGeometry {
  return new SphereGeometry(raio, divisoes, Math.max(5, Math.round(divisoes * 0.65)));
}

export function cilindro(raioDeCima: number, raioDeBaixo: number, altura: number, divisoes = 12): BufferGeometry {
  return new CylinderGeometry(raioDeCima, raioDeBaixo, altura, divisoes);
}

export function cone(raio: number, altura: number, divisoes = 10): BufferGeometry {
  return new ConeGeometry(raio, altura, divisoes);
}

export function anel(raio: number, espessura: number, arco = Math.PI * 2, divisoes = 20): BufferGeometry {
  return new TorusGeometry(raio, espessura, 6, divisoes, arco);
}

export type Perfil = readonly (readonly [raio: number, altura: number])[];

/** Peça torneada: gira o perfil em volta do eixo vertical. Com início e abertura, faz só uma fatia. */
export function torneado(perfil: Perfil, divisoes = 16, inicio = 0, abertura = Math.PI * 2): BufferGeometry {
  // Desenhado de cima para baixo, o perfil sairia do avesso; por isso a ordem é corrigida aqui.
  const perfilParaCima = areaDoPerfil(perfil) < 0 ? [...perfil].reverse() : perfil;
  return new LatheGeometry(
    perfilParaCima.map(([raio, altura]) => new Vector2(raio, altura)),
    divisoes,
    inicio,
    abertura,
  );
}

/** Positiva quando o perfil sobe pelo lado de fora; negativa quando desce. */
function areaDoPerfil(perfil: Perfil): number {
  const contornoFechado: Perfil = [...perfil, [0, perfil[perfil.length - 1]![1]], [0, perfil[0]![1]]];
  return contornoFechado.reduce((soma, [raio, altura], indice) => {
    const [proximoRaio, proximaAltura] = contornoFechado[(indice + 1) % contornoFechado.length]!;
    return soma + (raio * proximaAltura - proximoRaio * altura) / 2;
  }, 0);
}

/** Caixa com as quinas quebradas: a luz pega nelas e o objeto não parece um bloco de papelão. */
export function caixa(largura: number, altura: number, profundidade: number, quina = Math.min(largura, altura, profundidade) * 0.16): BufferGeometry {
  const fora = [largura / 2, altura / 2, profundidade / 2] as const;
  const dentro = fora.map((metade) => metade - quina) as [number, number, number];
  const vertices: number[] = [];
  const triangulos: number[] = [];

  // Cada canto tem três vértices, um para cada face que passa por ele.
  const verticeDoCanto = (lados: Trio, eixo: number): number => {
    const canto = (lados[0] > 0 ? 1 : 0) + (lados[1] > 0 ? 2 : 0) + (lados[2] > 0 ? 4 : 0);
    return canto * 3 + eixo;
  };
  for (let canto = 0; canto < 8; canto++) {
    const lados = [canto & 1 ? 1 : -1, canto & 2 ? 1 : -1, canto & 4 ? 1 : -1];
    for (let eixo = 0; eixo < 3; eixo++) for (let medida = 0; medida < 3; medida++) vertices.push(lados[medida]! * (medida === eixo ? fora[medida]! : dentro[medida]!));
  }
  const poligono = (cantos: number[]) => {
    const [primeiro, segundo, terceiro] = cantos.map((indice) => new Vector3().fromArray(vertices, indice * 3)) as [Vector3, Vector3, Vector3];
    const paraFora = segundo.clone().sub(primeiro).cross(terceiro.clone().sub(primeiro)).dot(primeiro) >= 0;
    const naOrdem = paraFora ? cantos : [...cantos].reverse();
    for (let indice = 1; indice < naOrdem.length - 1; indice++) triangulos.push(naOrdem[0]!, naOrdem[indice]!, naOrdem[indice + 1]!);
  };
  const sinais = [-1, 1] as const;
  for (let eixo = 0; eixo < 3; eixo++) {
    const [segundoEixo, terceiroEixo] = [(eixo + 1) % 3, (eixo + 2) % 3];
    const canto = (noEixo: number, noSegundo: number, noTerceiro: number): Trio => {
      const lados: [number, number, number] = [0, 0, 0];
      lados[eixo] = noEixo;
      lados[segundoEixo] = noSegundo;
      lados[terceiroEixo] = noTerceiro;
      return lados;
    };
    for (const lado of sinais) {
      poligono(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([segundo, terceiro]) => verticeDoCanto(canto(lado, segundo, terceiro), eixo)));
      for (const outroLado of sinais) {
        // A quina entre a face deste eixo e a do próximo.
        poligono([
          verticeDoCanto(canto(lado, outroLado, -1), eixo),
          verticeDoCanto(canto(lado, outroLado, 1), eixo),
          verticeDoCanto(canto(lado, outroLado, 1), segundoEixo),
          verticeDoCanto(canto(lado, outroLado, -1), segundoEixo),
        ]);
      }
    }
  }
  for (const x of sinais) for (const y of sinais) for (const z of sinais) poligono([0, 1, 2].map((eixo) => verticeDoCanto([x, y, z], eixo)));
  return comFacesPlanas(vertices, triangulos);
}

/** Cada face com a própria normal, para a quina aparecer. */
function comFacesPlanas(vertices: readonly number[], triangulos: readonly number[]): BufferGeometry {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new Float32BufferAttribute(triangulos.flatMap((indice) => vertices.slice(indice * 3, indice * 3 + 3)), 3));
  geometria.computeVertexNormals();
  return geometria;
}

/**
 * Tubo de pontas redondas que passa pelos pontos, com um raio para cada um: braços, tranças,
 * bigodes, chifres e cactos saem todos daqui.
 */
export function tubo(pontos: readonly Trio[], raios: readonly number[], lados = 7, divisoes = Math.max(1, (pontos.length - 1) * 2)): BufferGeometry {
  const curva = new CatmullRomCurve3(pontos.map((ponto) => new Vector3(...ponto)));
  const raioEm = (fracao: number) => {
    const lugar = fracao * (raios.length - 1);
    const indice = Math.min(raios.length - 2, Math.floor(lugar));
    return raios.length === 1 ? raios[0]! : raios[indice]! + (raios[indice + 1]! - raios[indice]!) * (lugar - indice);
  };
  const { tangents, normals, binormals } = curva.computeFrenetFrames(divisoes, false);
  const aneis: { centro: Vector3; quadro: number; raio: number; avanco: number }[] = [];
  const PASSOS_DA_PONTA = 2;
  // As pontas são meias esferas: o raio diminui enquanto o anel avança.
  for (let passo = 0; passo < PASSOS_DA_PONTA; passo++) {
    const angulo = (passo / PASSOS_DA_PONTA) * (Math.PI / 2);
    aneis.push({ centro: curva.getPoint(0), quadro: 0, raio: raioEm(0) * Math.sin(angulo), avanco: -raioEm(0) * Math.cos(angulo) });
  }
  for (let divisao = 0; divisao <= divisoes; divisao++) aneis.push({ centro: curva.getPoint(divisao / divisoes), quadro: divisao, raio: raioEm(divisao / divisoes), avanco: 0 });
  for (let passo = PASSOS_DA_PONTA - 1; passo >= 0; passo--) {
    const angulo = (passo / PASSOS_DA_PONTA) * (Math.PI / 2);
    aneis.push({ centro: curva.getPoint(1), quadro: divisoes, raio: raioEm(1) * Math.sin(angulo), avanco: raioEm(1) * Math.cos(angulo) });
  }
  return grade(lados, aneis.length - 1, true, (volta, comprimento) => {
    const { centro, quadro, raio, avanco } = aneis[Math.round(comprimento * (aneis.length - 1))]!;
    const angulo = volta * Math.PI * 2;
    const ponto = centro.clone().addScaledVector(tangents[quadro]!, avanco);
    ponto.addScaledVector(normals[quadro]!, Math.cos(angulo) * raio).addScaledVector(binormals[quadro]!, Math.sin(angulo) * raio);
    return [ponto.x, ponto.y, ponto.z];
  });
}

/** Faixa em volta de um eixo, como uma pulseira: aberta nas pontas, com a beirada dobrada para dentro. */
export function faixa(de: Trio, ate: Trio, raioNoComeco: number, raioNoFim = raioNoComeco, lados = 8): BufferGeometry {
  const comeco = new Vector3(...de);
  const eixo = new Vector3(...ate).sub(comeco);
  const deLado = new Vector3(eixo.y, -eixo.x, 0.001).normalize();
  const paraFrente = eixo.clone().cross(deLado).normalize();
  const aneis = [[0, raioNoComeco * 0.78], [0, raioNoComeco], [1, raioNoFim], [1, raioNoFim * 0.78]] as const;
  return grade(lados, aneis.length - 1, true, (volta, linha) => {
    const [avanco, raio] = aneis[Math.round(linha * (aneis.length - 1))]!;
    const angulo = volta * Math.PI * 2;
    const ponto = comeco.clone().addScaledVector(eixo, avanco).addScaledVector(deLado, Math.cos(angulo) * raio).addScaledVector(paraFrente, Math.sin(angulo) * raio);
    return [ponto.x, ponto.y, ponto.z];
  });
}

/**
 * Superfície desenhada por uma função de dois números de 0 a 1. Fechada na volta, a última
 * coluna encontra a primeira sem emenda na luz. O miolo é um ponto do lado de dentro; só é
 * preciso dizer qual é quando a superfície é quase plana.
 */
export function grade(colunas: number, linhas: number, fechadaNaVolta: boolean, lugar: (coluna: number, linha: number) => Trio, miolo?: Trio): BufferGeometry {
  const { vertices, triangulos } = tecer(colunas, linhas, fechadaNaVolta, lugar);
  return fecharMalha(vertices, triangulos, miolo);
}

function tecer(colunas: number, linhas: number, fechadaNaVolta: boolean, lugar: (coluna: number, linha: number) => Trio) {
  const colunasDeVertices = fechadaNaVolta ? colunas : colunas + 1;
  const vertices: number[] = [];
  for (let linha = 0; linha <= linhas; linha++) for (let coluna = 0; coluna < colunasDeVertices; coluna++) vertices.push(...lugar(coluna / colunas, linha / linhas));
  const triangulos: number[] = [];
  for (let linha = 0; linha < linhas; linha++) {
    for (let coluna = 0; coluna < colunas; coluna++) {
      const daqui = linha * colunasDeVertices + coluna;
      const doLado = linha * colunasDeVertices + ((coluna + 1) % colunasDeVertices);
      triangulos.push(daqui, doLado, doLado + colunasDeVertices, daqui, doLado + colunasDeVertices, daqui + colunasDeVertices);
    }
  }
  return { vertices, triangulos, colunasDeVertices };
}

interface OpcoesDaFolha {
  /** Pano encostado no corpo não mostra o lado de trás. */
  verso?: boolean;
  /** A primeira linha fica escondida, como a de uma aba dentro da copa. */
  semBeiradaNoComeco?: boolean;
  /** Um ponto do lado de dentro, para o pano não sair do avesso. */
  miolo?: Trio;
}

/** Folha de tecido, couro ou aba: a superfície da frente, a de trás e a beirada que une as duas. */
export function folha(
  colunas: number,
  linhas: number,
  fechadaNaVolta: boolean,
  espessura: number,
  lugar: (coluna: number, linha: number) => Trio,
  { verso = true, semBeiradaNoComeco = false, miolo }: OpcoesDaFolha = {},
): BufferGeometry {
  const { vertices, triangulos: daFrente, colunasDeVertices } = tecer(colunas, linhas, fechadaNaVolta, lugar);
  const quantidade = vertices.length / 3;
  const normais = normaisDe(vertices, daFrente);
  // A espessura vai para o lado de dentro, qualquer que seja o sentido em que a frente foi tecida.
  const paraDentro = miolo && volumeEmVolta(miolo, vertices, daFrente) < 0 ? espessura : -espessura;
  for (let medida = 0; medida < quantidade * 3; medida++) vertices.push(vertices[medida]! + normais[medida]! * paraDentro);
  const doVerso = daFrente.map((_, indice) => daFrente[indice - (indice % 3) + (2 - (indice % 3))]! + quantidade);
  const beirada: number[] = [];
  const fechar = (deUm: number, aoOutro: number) => beirada.push(deUm, deUm + quantidade, aoOutro + quantidade, deUm, aoOutro + quantidade, aoOutro);
  for (let coluna = 0; coluna < colunas; coluna++) {
    const proxima = (coluna + 1) % colunasDeVertices;
    if (!semBeiradaNoComeco) fechar(coluna, proxima);
    fechar(linhas * colunasDeVertices + proxima, linhas * colunasDeVertices + coluna);
  }
  if (!fechadaNaVolta) {
    for (let linha = 0; linha < linhas; linha++) {
      fechar((linha + 1) * colunasDeVertices, linha * colunasDeVertices);
      fechar(linha * colunasDeVertices + colunas, (linha + 1) * colunasDeVertices + colunas);
    }
  }
  return comLadosSeparados(vertices, verso ? [daFrente, doVerso, beirada] : [daFrente, beirada], verso ? undefined : miolo);
}

/** Fita que vai e volta entre duas distâncias: o bordado do sombrero e do poncho. */
export function zigueZague(voltas: number, grossura: number, lugar: (coluna: number, distancia: number) => Trio): BufferGeometry {
  return grade(voltas * 2, 1, false, (coluna, linha) => {
    const naPonta = Math.round(coluna * voltas * 2) % 2;
    return lugar(coluna, naPonta * (1 - grossura) + linha * grossura);
  });
}

/** Botão, sarda ou prego: um disco baixo de poucos lados, virado para a frente. */
export function disco(raio: number, altura: number, lados = 7): BufferGeometry {
  return new CylinderGeometry(raio * 0.8, raio, altura, lados).rotateX(Math.PI / 2);
}

/** Junta grupos de triângulos sem misturar a luz de um com a do outro. */
function comLadosSeparados(vertices: readonly number[], grupos: readonly (readonly number[])[], miolo?: Trio): BufferGeometry {
  const posicoes: number[] = [];
  const triangulos: number[] = [];
  for (const grupo of grupos) {
    const copias = new Map<number, number>();
    for (const vertice of grupo) {
      let copia = copias.get(vertice);
      if (copia === undefined) {
        copia = posicoes.length / 3;
        copias.set(vertice, copia);
        posicoes.push(vertices[vertice * 3]!, vertices[vertice * 3 + 1]!, vertices[vertice * 3 + 2]!);
      }
      triangulos.push(copia);
    }
  }
  return fecharMalha(posicoes, triangulos, miolo);
}

/** Monta a geometria com as faces viradas para longe do miolo, não importa em que sentido ela foi desenhada. */
function fecharMalha(vertices: readonly number[], todosOsTriangulos: readonly number[], miolo = mediaDosPontos(vertices)): BufferGeometry {
  const triangulos = tirarTriangulosVazios(vertices, todosOsTriangulos);
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometria.setIndex(volumeEmVolta(miolo, vertices, triangulos) < 0 ? triangulos.reverse() : triangulos);
  geometria.computeVertexNormals();
  return geometria;
}

function normaisDe(vertices: readonly number[], triangulos: readonly number[]): ArrayLike<number> {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometria.setIndex([...triangulos]);
  geometria.computeVertexNormals();
  return geometria.getAttribute('normal').array;
}

/** Nos polos, uma linha inteira de pontos cai no mesmo lugar, e metade dos triângulos não tem área. */
function tirarTriangulosVazios(vertices: readonly number[], triangulos: readonly number[]): number[] {
  const saoOMesmo = (umVertice: number, outro: number) =>
    [0, 1, 2].every((eixo) => Math.abs(vertices[umVertice * 3 + eixo]! - vertices[outro * 3 + eixo]!) < 0.0001);
  const cheios: number[] = [];
  for (let canto = 0; canto < triangulos.length; canto += 3) {
    const [umCanto, segundo, terceiro] = [triangulos[canto]!, triangulos[canto + 1]!, triangulos[canto + 2]!];
    if (saoOMesmo(umCanto, segundo) || saoOMesmo(segundo, terceiro) || saoOMesmo(terceiro, umCanto)) continue;
    cheios.push(umCanto, segundo, terceiro);
  }
  return cheios;
}

function mediaDosPontos(vertices: readonly number[]): Trio {
  const soma = [0, 0, 0] as [number, number, number];
  vertices.forEach((medida, indice) => (soma[indice % 3]! += (medida * 3) / vertices.length));
  return soma;
}

/** Positivo quando as faces olham para longe do miolo. */
function volumeEmVolta(miolo: Trio, vertices: readonly number[], triangulos: readonly number[]): number {
  const meio = new Vector3(...miolo);
  const cantos = [new Vector3(), new Vector3(), new Vector3()] as const;
  let volume = 0;
  for (let triangulo = 0; triangulo < triangulos.length; triangulo += 3) {
    cantos.forEach((canto, indice) => canto.fromArray(vertices, triangulos[triangulo + indice]! * 3).sub(meio));
    volume += cantos[0].dot(cantos[1].clone().cross(cantos[2]));
  }
  return volume;
}

/** Chapa recortada a partir de um desenho plano, com o meio da espessura em z = 0. */
export function recorte(desenho: Shape, espessura: number, arredondamento = 0, curvas = 6): BufferGeometry {
  const geometria = new ExtrudeGeometry(desenho, {
    depth: espessura,
    curveSegments: curvas,
    bevelEnabled: arredondamento > 0,
    bevelSize: arredondamento,
    bevelThickness: arredondamento,
    bevelSegments: 1,
  });
  return geometria.translate(0, 0, -espessura / 2);
}

export function poligono(pontos: readonly (readonly [number, number])[]): Shape {
  return new Shape(pontos.map(([horizontal, vertical]) => new Vector2(horizontal, vertical)));
}

export function estrela(pontas: number, raioDeFora: number, raioDeDentro: number, giro = Math.PI / 2): Shape {
  return poligono(
    Array.from({ length: pontas * 2 }, (_, indice) => {
      const angulo = giro + (indice * Math.PI) / pontas;
      const raio = indice % 2 === 0 ? raioDeFora : raioDeDentro;
      return [Math.cos(angulo) * raio, Math.sin(angulo) * raio] as const;
    }),
  );
}
