import { lerAparencia, type Aparencia } from '@coiote/compartilhado';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { carregarPerfil } from '../src/perfilSalvo';

const guardado = new Map<string, string>();
beforeEach(() => {
  guardado.clear();
  vi.stubGlobal('window', { localStorage: { getItem: (chave: string) => guardado.get(chave) ?? null } });
});
const guardarPerfil = (aparencia: unknown) => guardado.set('coiote-manco:perfil', JSON.stringify({ nome: 'Bia', aparencia }));

const DE_HOJE: Aparencia = {
  rosto: 'dona', tomDePele: '#b57445', cabelo: 'coque', corDoCabelo: '#c8622a', barba: 'nenhuma',
  roupa: 'vestido', corDaRoupa: '#2f6aa3', chapeu: 'surrado', corDoChapeu: '#dcb473', acessorio: 'oculos',
};

describe('personagem salvo no aparelho', () => {
  it('volta igual', () => {
    guardarPerfil(DE_HOJE);
    expect(carregarPerfil()).toEqual({ nome: 'Bia', aparencia: DE_HOJE });
  });

  it('da versão antiga, fica com as cores correspondentes', () => {
    guardarPerfil({ ...DE_HOJE, tomDePele: '#96603d', corDoCabelo: '#8f4a22', corDaRoupa: '#2d3d55', corDoChapeu: '#a08258' });
    expect(carregarPerfil().aparencia).toEqual(DE_HOJE);
  });

  it.each([undefined, null, 'vaqueiro', { ...DE_HOJE, chapeu: 'coroa' }])('estragado, dá lugar a um sorteado: %j', (aparencia) => {
    guardarPerfil(aparencia);
    expect(lerAparencia(carregarPerfil().aparencia)).not.toBeNull();
  });
});
