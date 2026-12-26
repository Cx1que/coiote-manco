import {
  CORES_DE_CABELO,
  CORES_DE_CHAPEU,
  CORES_DE_ROUPA,
  TONS_DE_PELE,
  lerAparencia,
  lerNome,
  sortearAparencia,
  type Aparencia,
  type PerfilDoJogador,
} from '@coiote/compartilhado';
import { guardar, lerGuardado } from './armazenamento';

const CHAVE_DO_PERFIL = 'coiote-manco:perfil';
const CHAVE_DO_SOM = 'coiote-manco:som';

export interface PreferenciasDeSom {
  efeitos: boolean;
  musica: boolean;
}

/** Na primeira visita o personagem é sorteado, para os amigos não chegarem todos iguais. */
export function carregarPerfil(): PerfilDoJogador {
  const perfilGuardado = lerGuardado<PerfilDoJogador>('localStorage', CHAVE_DO_PERFIL);
  return {
    nome: lerNome(perfilGuardado?.nome) ?? '',
    aparencia: lerAparencia(trocarCoresAntigas(perfilGuardado?.aparencia)) ?? sortearAparencia(Math.random),
  };
}

/** As cores da primeira versão do jogo, na mesma ordem das de hoje. */
const CORES_ANTIGAS = [
  ['tomDePele', ['#e9b99a', '#d59f7a', '#bb7f58', '#96603d', '#7b4e34', '#5c3a2a'], TONS_DE_PELE],
  ['corDoCabelo', ['#1d1613', '#3b2417', '#6b4022', '#8f4a22', '#b08a4e', '#8b857b', '#d8d2c4'], CORES_DE_CABELO],
  ['corDaRoupa', ['#6e2620', '#2d3d55', '#33473a', '#8a6326', '#5a3a24', '#25211f', '#6c665c', '#7a4a3a'], CORES_DE_ROUPA],
  ['corDoChapeu', ['#4a2f1d', '#1e1a18', '#a08258', '#6b5a48', '#3c4038', '#7d3b28'], CORES_DE_CHAPEU],
] as const;

/** Quem montou o personagem antes de o jogo virar desenho não precisa montar de novo. */
function trocarCoresAntigas(aparencia: Aparencia | undefined): Aparencia | undefined {
  if (!aparencia) return undefined;
  const trocadas = CORES_ANTIGAS.map(([campo, antigas, novas]) => {
    const indice = (antigas as readonly string[]).indexOf(aparencia[campo]);
    return [campo, novas[indice] ?? aparencia[campo]];
  });
  return { ...aparencia, ...Object.fromEntries(trocadas) };
}

export function salvarPerfil(perfil: PerfilDoJogador): void {
  guardar('localStorage', CHAVE_DO_PERFIL, perfil);
}

export function carregarSom(): PreferenciasDeSom {
  return { efeitos: true, musica: true, ...lerGuardado<PreferenciasDeSom>('localStorage', CHAVE_DO_SOM) };
}

export function salvarSom(preferencias: PreferenciasDeSom): void {
  guardar('localStorage', CHAVE_DO_SOM, preferencias);
}
