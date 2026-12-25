import {
  EMOTES,
  FRASES,
  lerAparencia,
  lerCodigo,
  lerNome,
  type AcaoDoJogador,
  type Emote,
  type Jogada,
  type MensagemDoCliente,
  type PerfilDoJogador,
} from '@coiote/compartilhado';

type Conteudo = Record<string, unknown>;

const GIRO_MAXIMO = 2;
const INCLINACAO_MAXIMA = 1.3;
const TAMANHO_MAXIMO_DE_UM_ID = 40;

/** Confere campo por campo o que chegou da rede. Devolve null para qualquer coisa fora do combinado. */
export function lerMensagem(texto: string): MensagemDoCliente | null {
  const conteudo = lerJson(texto);
  if (!conteudo) return null;
  switch (conteudo['tipo']) {
    case 'chegar':
      return {
        tipo: 'chegar',
        codigo: lerCodigo(conteudo['codigo']),
        chave: lerTextoCurto(conteudo['chave']),
        mesmaAba: conteudo['mesmaAba'] === true,
      };
    case 'sentar':
    case 'mudarPerfil': {
      const perfil = lerPerfil(conteudo['perfil']);
      return perfil && { tipo: conteudo['tipo'], perfil };
    }
    case 'levantar':
      return { tipo: 'levantar' };
    case 'sinal':
      return { tipo: 'sinal' };
    case 'acao': {
      const acao = lerAcao(conteudo['acao']);
      return acao && { tipo: 'acao', acao };
    }
    default:
      return null;
  }
}

function lerAcao(valor: unknown): AcaoDoJogador | null {
  if (!eObjeto(valor)) return null;
  const alvoId = lerTextoCurto(valor['alvoId']);
  switch (valor['tipo']) {
    case 'jogar': {
      const jogada = lerJogada(valor['jogada']);
      return jogada && { tipo: 'jogar', jogada };
    }
    case 'emote': {
      const emote: Emote | undefined = EMOTES.find((candidato) => candidato === valor['emote']);
      return emote ? { tipo: 'emote', emote, alvoId } : null;
    }
    case 'tomate':
    case 'brinde':
      return alvoId ? { tipo: valor['tipo'], alvoId } : null;
    case 'mandarFichas':
      return alvoId && typeof valor['valor'] === 'number' ? { tipo: 'mandarFichas', alvoId, valor: valor['valor'] } : null;
    case 'frase': {
      const indiceDaFrase = valor['indiceDaFrase'];
      const existe = typeof indiceDaFrase === 'number' && Number.isInteger(indiceDaFrase) && indiceDaFrase >= 0 && indiceDaFrase < FRASES.length;
      return existe ? { tipo: 'frase', indiceDaFrase } : null;
    }
    case 'olhar': {
      const olhar = valor['olhar'];
      if (!eObjeto(olhar)) return null;
      const giro = lerNumeroLimitado(olhar['giro'], GIRO_MAXIMO);
      const inclinacao = lerNumeroLimitado(olhar['inclinacao'], INCLINACAO_MAXIMA);
      return giro !== null && inclinacao !== null ? { tipo: 'olhar', olhar: { giro, inclinacao } } : null;
    }
    default:
      return null;
  }
}

function lerJogada(valor: unknown): Jogada | null {
  if (!eObjeto(valor)) return null;
  switch (valor['tipo']) {
    case 'desistir':
    case 'passar':
    case 'pagar':
      return { tipo: valor['tipo'] };
    case 'aumentar':
      return typeof valor['para'] === 'number' ? { tipo: 'aumentar', para: valor['para'] } : null;
    default:
      return null;
  }
}

function lerPerfil(valor: unknown): PerfilDoJogador | null {
  if (!eObjeto(valor)) return null;
  const nome = lerNome(valor['nome']);
  const aparencia = lerAparencia(valor['aparencia']);
  return nome && aparencia ? { nome, aparencia } : null;
}

function lerJson(texto: string): Conteudo | null {
  try {
    const valor: unknown = JSON.parse(texto);
    return eObjeto(valor) ? valor : null;
  } catch {
    return null;
  }
}

const eObjeto = (valor: unknown): valor is Conteudo => typeof valor === 'object' && valor !== null && !Array.isArray(valor);

function lerTextoCurto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 && valor.length <= TAMANHO_MAXIMO_DE_UM_ID ? valor : null;
}

/** Arredonda para três casas: a cabeça não precisa de mais que isso, e a mensagem fica menor. */
function lerNumeroLimitado(valor: unknown, limite: number): number | null {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  return Math.round(Math.min(limite, Math.max(-limite, valor)) * 1000) / 1000;
}
