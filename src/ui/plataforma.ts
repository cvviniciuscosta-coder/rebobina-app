/** Detecção do aparelho e do navegador, para ajustar o que cada um aguenta. */

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

/** iPhone ou iPad (o iPad novo se apresenta como Mac, mas tem tela de toque). */
export const ehIOS =
  /iP(hone|ad|od)/.test(ua) ||
  (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Safari (no iPhone, todo navegador usa o motor do Safari). */
export const ehSafari = ehIOS || /^((?!chrome|chromium|crios|fxios|edg|android).)*safari/i.test(ua);

export const ehCelular = ehIOS || /Android|Mobi/i.test(ua);

/** Resumo do aparelho para os detalhes de erro (sem nada pessoal). */
export function descreverAparelho(): string {
  const tela = typeof screen !== 'undefined' ? `${screen.width}x${screen.height}` : '?';
  const memoria = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return [
    ua,
    `tela ${tela}`,
    memoria ? `memória ~${memoria} GB` : '',
    `WebCodecs: ${typeof VideoEncoder !== 'undefined' ? 'sim' : 'não'}`,
    `AudioEncoder: ${typeof AudioEncoder !== 'undefined' ? 'sim' : 'não'}`,
  ]
    .filter(Boolean)
    .join(' | ');
}
