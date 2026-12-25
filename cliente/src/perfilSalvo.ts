import { lerAparencia, lerNome, sortearAparencia, type PerfilDoJogador } from '@coiote/compartilhado';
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
    aparencia: lerAparencia(perfilGuardado?.aparencia) ?? sortearAparencia(Math.random),
  };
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
