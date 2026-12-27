import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';

/**
 * Tira um quadro do vídeo gravado para ser a capinha da fita na estante.
 * Pequena (cerca de 15 KB) para caber junto das informações da fita.
 */
export async function capaDoVideo(blob: Blob): Promise<string | null> {
  if (typeof VideoDecoder === 'undefined') return null;
  let input: Input | null = null;
  try {
    input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
    const trilha = await input.getPrimaryVideoTrack();
    if (!trilha || !(await trilha.canDecode())) return null;
    const duracao = await trilha.computeDuration();
    const vertical = trilha.displayHeight > trilha.displayWidth;
    const sink = new CanvasSink(trilha, { width: vertical ? 180 : 320, height: vertical ? 320 : 180, fit: 'cover' });
    // Um pouco depois da abertura, onde já aparecem as cenas
    const quadro = await sink.getCanvas(Math.min(Math.max(4.5, duracao * 0.3), duracao - 0.5));
    if (!quadro) return null;
    const canvas = quadro.canvas as HTMLCanvasElement;
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  } finally {
    input?.dispose();
  }
}
