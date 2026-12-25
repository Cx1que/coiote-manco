import { lerCodigo } from '@coiote/compartilhado';

const PARAMETRO_DA_MESA = 'mesa';

export function lerCodigoDoEndereco(): string | null {
  return lerCodigo(new URLSearchParams(window.location.search).get(PARAMETRO_DA_MESA));
}

/** Acha o código no meio do que a pessoa digitou ou colou: "Espora 4821" ou o link inteiro. */
export function procurarCodigo(texto: string): string | null {
  const [, palavra, numero] = texto.toLowerCase().match(/([a-z]{3,12})[-\s]*(\d{4})(?!\d)/) ?? [];
  return palavra && numero ? lerCodigo(`${palavra}-${numero}`) : null;
}

/** Link que leva qualquer pessoa para esta mesa. */
export function montarLink(codigo: string): string {
  const link = new URL(window.location.href);
  link.search = new URLSearchParams({ [PARAMETRO_DA_MESA]: codigo }).toString();
  link.hash = '';
  return link.toString();
}

/** O endereço do navegador vira o próprio convite, e recarregar a página volta para a mesma mesa. */
export function mostrarCodigoNoEndereco(codigo: string): void {
  if (lerCodigoDoEndereco() !== codigo) window.history.replaceState(null, '', montarLink(codigo));
}

export function irParaAMesa(codigo: string): void {
  window.location.assign(montarLink(codigo));
}

export function abrirMesaNova(): void {
  window.location.assign(window.location.pathname);
}

/** No computador, copiar o link é mais prático do que a janela de compartilhar do sistema. */
export const podeCompartilhar = (): boolean => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

export async function compartilharConvite(codigo: string): Promise<void> {
  try {
    await navigator.share({ title: 'Coiote Manco', text: 'Bora jogar pôquer? Tem uma cadeira para você no saloon.', url: montarLink(codigo) });
  } catch {
    // A pessoa fechou a janela de compartilhar sem escolher ninguém.
  }
}

/** Devolve falso quando o navegador não deixa copiar; a tela mostra o link para copiar à mão. */
export async function copiarLink(codigo: string): Promise<boolean> {
  const link = montarLink(codigo);
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    return copiarPeloJeitoAntigo(link);
  }
}

/** Fora do "https" (jogando na rede de casa, por exemplo) só este jeito funciona. */
function copiarPeloJeitoAntigo(texto: string): boolean {
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.style.position = 'fixed';
  campo.style.opacity = '0';
  document.body.append(campo);
  campo.select();
  const copiou = document.execCommand('copy');
  campo.remove();
  return copiou;
}
