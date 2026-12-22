import { BANHOS, type CarimboCamera } from './fita';
import { type SegmentoCorte } from './planejador';

export const DURACAO_FADE_IN = 1.2;
export const DURACAO_FADE_OUT = 1.5;
export const DURACAO_TRANSICAO = 0.32;

/**
 * Brilho do quadro (0 = preto, 1 = cheio) no instante t.
 * Usado igualzinho pela prévia e pela exportação, para o MP4 sair como a prévia.
 */
export function calcularFade(
  t: number,
  duracaoTotal: number,
  _segmentos: SegmentoCorte[],
  carimbo?: CarimboCamera
): number {
  let f = 1;
  if (carimbo?.fadeInicioFim ?? true) {
    if (t < DURACAO_FADE_IN) f = Math.min(f, t / DURACAO_FADE_IN);
    const restante = duracaoTotal - t;
    if (restante < DURACAO_FADE_OUT) f = Math.min(f, restante / DURACAO_FADE_OUT);
  }
  return Math.max(0, Math.min(1, f));
}

/** Índice do segmento que toca no instante t. */
export function indiceSegmentoEm(t: number, segmentos: SegmentoCorte[]): number {
  for (let i = 0; i < segmentos.length; i++) {
    if (t >= segmentos[i].inicioNaMusica && t < segmentos[i].fimNaMusica) return i;
  }
  return Math.max(0, segmentos.length - 1);
}

/**
 * Transição suave = mistura (crossfade) entre a cena que sai e a que entra,
 * logo depois do corte. Sem escurecer a tela.
 * Retorna o peso da cena anterior (1 → 0) ou null se não há transição agora.
 */
export function calcularTransicao(
  t: number,
  segmentos: SegmentoCorte[],
  carimbo?: CarimboCamera
): { indiceAnterior: number; pesoAnterior: number } | null {
  if (!(carimbo?.corteSuave ?? true)) return null;
  const i = indiceSegmentoEm(t, segmentos);
  if (i <= 0) return null;
  const dt = t - segmentos[i].inicioNaMusica;
  const dur = Math.min(segmentos[i].transicao ?? DURACAO_TRANSICAO, segmentos[i].duracaoCorte * 0.45);
  if (dur <= 0.01 || dt < 0 || dt >= dur) return null;
  const x = dt / dur;
  const suave = x * x * (3 - 2 * x);
  return { indiceAnterior: i - 1, pesoAnterior: 1 - suave };
}

/** Cor do banho no instante t ("mudando" troca de cor a cada cena). */
export function corDoBanho(
  t: number,
  segmentos: SegmentoCorte[],
  carimbo?: CarimboCamera
): [number, number, number] | null {
  const b = carimbo?.banho;
  if (!b) return null;
  if (b !== 'mudando') return BANHOS.find((x) => x.id === b)?.cor ?? null;
  const i = indiceSegmentoEm(t, segmentos);
  return BANHOS[i % BANHOS.length].cor;
}

/** Alguns cortes (cerca de 1 em 3, sempre os mesmos para a mesma montagem) ganham luz estourando. */
export function luzNoCorte(
  t: number,
  segmentos: SegmentoCorte[],
  carimbo?: CarimboCamera
): { intensidade: number; semente: number } {
  if (!carimbo?.queima) return { intensidade: 0, semente: 0 };
  for (let i = 1; i < segmentos.length; i++) {
    const escolhido = ((i * 7919 + Math.round(segmentos[i].inicioNoVideo * 13)) % 10) < 3;
    if (!escolhido) continue;
    const dt = t - segmentos[i].inicioNaMusica;
    if (dt < -0.35 || dt > 0.6) continue;
    const x = dt < 0 ? 1 - -dt / 0.35 : 1 - dt / 0.6;
    const suave = x * x * (3 - 2 * x);
    return { intensidade: suave, semente: i };
  }
  return { intensidade: 0, semente: 0 };
}

/** Tudo o que muda quadro a quadro além do fade: usado igual na prévia e na gravação. */
export function efeitosDoQuadro(t: number, segmentos: SegmentoCorte[], carimbo?: CarimboCamera) {
  const luz = luzNoCorte(t, segmentos, carimbo);
  return {
    banho: corDoBanho(t, segmentos, carimbo),
    queima: luz.intensidade,
    sementeQueima: luz.semente,
    janelaAspecto: aspectoDaJanela(carimbo),
  };
}

/** Proporção da janela da imagem (4:3 ou cinema 2,39:1), ou undefined para tela cheia. */
export function aspectoDaJanela(carimbo?: CarimboCamera): number | undefined {
  const j = carimbo?.janela ?? (carimbo?.janela43 ? '4:3' : undefined);
  if (j === '4:3') return 4 / 3;
  if (j === 'cinema') return 2.39;
  return undefined;
}
