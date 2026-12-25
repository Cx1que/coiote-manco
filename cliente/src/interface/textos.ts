import type { Acessorio, Barba, Cabelo, CartaNaMesa, Chapeu, Emote, Rosto, Roupa, Rua, UltimaAcao } from '@coiote/compartilhado';

export const NOMES_DOS_ROSTOS: Record<Rosto, string> = {
  calejado: 'Calejado',
  jovem: 'Jovem',
  bonachao: 'Bonachão',
  velho: 'Veterano',
  moca: 'Moça',
  dona: 'Dona',
};

export const NOMES_DOS_CABELOS: Record<Cabelo, string> = {
  careca: 'Careca',
  curto: 'Curto',
  penteado: 'Penteado',
  comprido: 'Comprido',
  trancas: 'Tranças',
  coque: 'Coque',
  crespo: 'Crespo',
};

export const NOMES_DAS_BARBAS: Record<Barba, string> = {
  nenhuma: 'Sem barba',
  porFazer: 'Por fazer',
  bigode: 'Bigode',
  cavanhaque: 'Cavanhaque',
  cheia: 'Cheia',
  longa: 'Longa',
};

export const NOMES_DAS_ROUPAS: Record<Roupa, string> = {
  colete: 'Colete',
  sobretudo: 'Casacão',
  poncho: 'Poncho',
  jogador: 'Jogador',
  xerife: 'Xerife',
  vestido: 'Vestido',
};

export const NOMES_DOS_CHAPEUS: Record<Chapeu, string> = {
  nenhum: 'Sem chapéu',
  vaqueiro: 'Vaqueiro',
  abaReta: 'Aba reta',
  surrado: 'Surrado',
  coco: 'Coco',
  cartola: 'Cartola',
  sombrero: 'Sombrero',
};

export const NOMES_DOS_ACESSORIOS: Record<Acessorio, string> = {
  nenhum: 'Nada',
  lenco: 'Lenço',
  oculos: 'Óculos',
  tapaOlho: 'Tapa-olho',
  palito: 'Palito',
};

export const NOMES_DOS_EMOTES: Record<Emote, string> = {
  cumprimentar: 'Cumprimentar',
  aplaudir: 'Aplaudir',
  rir: 'Rir',
  chorar: 'Chorar',
  baterNaMesa: 'Bater na mesa',
  apontar: 'Apontar',
};

export const NOMES_DAS_RUAS: Record<Rua, string> = { preFlop: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };

const formatador = new Intl.NumberFormat('pt-BR');

export const formatarFichas = (quantidade: number): string => formatador.format(quantidade);

export function formatarSaldo(quantidade: number): string {
  if (quantidade === 0) return '0';
  return `${quantidade > 0 ? '+' : '−'}${formatador.format(Math.abs(quantidade))}`;
}

export const contarPessoas = (quantidade: number): string => (quantidade === 1 ? '1 pessoa' : `${quantidade} pessoas`);

const formatadorDeLista = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** "Bia", "Bia e Lu" ou "Bia, Lu e Tonhão". */
export const listarNomes = (nomes: readonly string[]): string => formatadorDeLista.format(nomes);

export const nomeDaCarta = (face: CartaNaMesa['face']): string => (face ? `${face.valor} de ${face.naipe}` : 'Carta fechada');

/** O que aparece embaixo do nome de quem acabou de jogar. */
export function descreverAcao({ tipo, valor }: UltimaAcao): string {
  switch (tipo) {
    case 'smallBlind':
      return `small blind ${formatarFichas(valor)}`;
    case 'bigBlind':
      return `big blind ${formatarFichas(valor)}`;
    case 'passou':
      return 'passou';
    case 'desistiu':
      return 'desistiu';
    case 'pagou':
      return `pagou ${formatarFichas(valor)}`;
    case 'apostou':
      return `apostou ${formatarFichas(valor)}`;
    case 'aumentou':
      return `aumentou para ${formatarFichas(valor)}`;
    case 'allIn':
      return `all-in ${formatarFichas(valor)}`;
  }
}
