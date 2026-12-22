/**
 * "Assiste" cada vídeo em miniatura e dá uma nota (0..1) para cada trecho:
 * - escuro demais ou estourado → nota baixa
 * - desfocado (pouca nitidez em relação ao resto do vídeo) → nota baixa
 * - tremido (muita diferença entre quadros vizinhos) → nota baixa
 * O planejador usa essas notas para preferir os melhores momentos de cada vídeo.
 * Tudo roda no aparelho, com WebCodecs (Mediabunny), em 64×36 pixels.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';

export interface NotasTakes {
  /** Intervalo entre notas, em segundos. */
  passo: number;
  notas: number[];
}

const L = 64;
const A = 36;

export async function analisarTakes(arquivo: Blob, duracao: number): Promise<NotasTakes | null> {
  if (typeof VideoDecoder === 'undefined' || !(duracao > 0)) return null;
  let input: Input | null = null;
  try {
    input = new Input({ formats: ALL_FORMATS, source: new BlobSource(arquivo) });
    const trilha = await input.getPrimaryVideoTrack();
    if (!trilha || !(await trilha.canDecode())) return null;
    const sink = new CanvasSink(trilha, { width: L, height: A, fit: 'fill', poolSize: 2 });

    const passo = Math.max(0.5, duracao / 240);
    const tempos: number[] = [];
    for (let t = 0.05; t < duracao - 0.05; t += passo) tempos.push(t);
    if (tempos.length === 0) return null;

    const brilho: number[] = [];
    const nitidez: number[] = [];
    const movimento: number[] = [];
    let anterior: Float32Array | null = null;
    const luma = new Float32Array(L * A);

    for await (const quadro of sink.canvasesAtTimestamps(tempos)) {
      if (!quadro) {
        brilho.push(brilho[brilho.length - 1] ?? 0.5);
        nitidez.push(nitidez[nitidez.length - 1] ?? 0);
        movimento.push(0);
        continue;
      }
      const ctx = (quadro.canvas as HTMLCanvasElement).getContext('2d', { willReadFrequently: true }) as
        | CanvasRenderingContext2D
        | null;
      if (!ctx) continue;
      const d = ctx.getImageData(0, 0, L, A).data;
      let soma = 0;
      for (let i = 0, j = 0; i < d.length; i += 4, j++) {
        const y = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        luma[j] = y;
        soma += y;
      }
      brilho.push(soma / (L * A));
      // Nitidez: energia do laplaciano
      let lap = 0;
      for (let y = 1; y < A - 1; y++) {
        for (let x = 1; x < L - 1; x++) {
          const k = y * L + x;
          lap += Math.abs(4 * luma[k] - luma[k - 1] - luma[k + 1] - luma[k - L] - luma[k + L]);
        }
      }
      nitidez.push(lap / ((L - 2) * (A - 2)));
      // Movimento: diferença média para o quadro anterior
      if (anterior) {
        let dif = 0;
        for (let k = 0; k < luma.length; k++) dif += Math.abs(luma[k] - anterior[k]);
        movimento.push(dif / luma.length);
      } else {
        movimento.push(0);
      }
      anterior = Float32Array.from(luma);
    }

    // Normaliza nitidez e movimento DENTRO do vídeo (cada câmera tem sua própria escala)
    const ordenar = (v: number[]) => [...v].sort((a, b) => a - b);
    const nitOrd = ordenar(nitidez);
    const movOrd = ordenar(movimento);
    const pct = (ord: number[], p: number) => ord[Math.min(ord.length - 1, Math.floor(p * ord.length))] ?? 0;
    const nitBaixa = pct(nitOrd, 0.1);
    const nitAlta = pct(nitOrd, 0.9) || 1e-6;
    const movTremido = pct(movOrd, 0.85);

    const notas = brilho.map((b, i) => {
      const luz = b < 0.06 ? 0 : b < 0.16 ? (b - 0.06) / 0.1 : b > 0.94 ? 0.3 : 1;
      const foco = Math.max(0, Math.min(1, (nitidez[i] - nitBaixa) / Math.max(1e-6, nitAlta - nitBaixa)));
      const tremor = movimento[i] > movTremido && movTremido > 0.04 ? 0.45 : 1;
      return Number((luz * (0.35 + 0.65 * foco) * tremor).toFixed(3));
    });
    return { passo, notas };
  } catch (erro) {
    console.warn('[Rebobina] Não consegui analisar os takes deste vídeo.', erro);
    return null;
  } finally {
    input?.dispose?.();
  }
}

/** Nota média de um trecho [ini, ini + dur] (1 quando não há análise). */
export function notaDoTrecho(analise: NotasTakes | null | undefined, ini: number, dur: number): number {
  if (!analise || analise.notas.length === 0) return 1;
  const a = Math.max(0, Math.floor(ini / analise.passo));
  const b = Math.min(analise.notas.length, Math.ceil((ini + dur) / analise.passo));
  if (b <= a) return analise.notas[Math.min(a, analise.notas.length - 1)] ?? 1;
  let s = 0;
  let pior = 1;
  for (let i = a; i < b; i++) {
    s += analise.notas[i];
    pior = Math.min(pior, analise.notas[i]);
  }
  // média puxada pelo pior momento: um trecho com 1 s preto no meio não é bom
  return (s / (b - a)) * 0.7 + pior * 0.3;
}
