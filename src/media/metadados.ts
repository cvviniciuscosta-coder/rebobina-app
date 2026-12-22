import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';

const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

async function lerTags(arquivo: Blob) {
  let input: Input | null = null;
  try {
    input = new Input({ formats: ALL_FORMATS, source: new BlobSource(arquivo) });
    return await input.getMetadataTags();
  } catch {
    return null;
  } finally {
    input?.dispose?.();
  }
}

function dataPlausivel(d: Date | undefined | null): d is Date {
  if (!d || Number.isNaN(d.getTime())) return false;
  const ano = d.getFullYear();
  // 1904/1970 são "datas zero" de câmeras sem relógio; futuro também não serve
  return ano >= 1985 && d.getTime() <= Date.now() + 86400000;
}

/**
 * Data em que o vídeo foi gravado: primeiro a dos metadados (câmera/celular);
 * se não houver, a data de modificação do arquivo.
 */
export async function dataDeGravacao(arquivo: File): Promise<Date | null> {
  const tags = await lerTags(arquivo);
  if (dataPlausivel(tags?.date)) return tags!.date!;
  const mod = new Date(arquivo.lastModified);
  return dataPlausivel(mod) ? mod : null;
}

/** A data mais antiga entre os vídeos (a abertura mostra quando a história começou). */
export async function dataMaisAntiga(arquivos: File[]): Promise<Date | null> {
  let menor: Date | null = null;
  for (const a of arquivos.slice(0, 30)) {
    const d = await dataDeGravacao(a);
    if (d && (!menor || d < menor)) menor = d;
  }
  return menor;
}

/** "14 MAR 2009" */
export function formatarDataFita(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Artista - Título" a partir das etiquetas do MP3/M4A, quando existem. */
export async function nomeDaMusicaPelasTags(arquivo: File): Promise<string | null> {
  const tags = await lerTags(arquivo);
  const titulo = tags?.title?.trim();
  const artista = tags?.artist?.trim();
  if (titulo && artista) return `${artista} - ${titulo}`;
  return titulo || null;
}
