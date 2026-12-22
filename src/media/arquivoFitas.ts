/**
 * Guarda os MP4 gravados no armazenamento interno do navegador (OPFS), no próprio aparelho.
 * Assim a estante consegue assistir e baixar a fita de novo, sem upload nenhum.
 */
export type VersaoFita = '16:9' | '9:16';

const PASTA = 'fitas';

function nomeArquivo(id: string, versao: VersaoFita) {
  return `${id.replace(/[^\w-]/g, '_')}_${versao === '9:16' ? 'celular' : 'tv'}.mp4`;
}

export function armazenamentoDisponivel(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.storage?.getDirectory);
}

async function pasta(): Promise<FileSystemDirectoryHandle | null> {
  if (!armazenamentoDisponivel()) return null;
  try {
    const raiz = await navigator.storage.getDirectory();
    return await raiz.getDirectoryHandle(PASTA, { create: true });
  } catch {
    return null;
  }
}

/** Salva o vídeo. Retorna false se o navegador não deixou (sem espaço, modo anônimo...). */
export async function guardarMp4(id: string, versao: VersaoFita, video: Blob): Promise<boolean> {
  const dir = await pasta();
  if (!dir) return false;
  try {
    // Pede para o navegador não apagar sozinho quando faltar espaço
    void navigator.storage.persist?.();
    const arq = await dir.getFileHandle(nomeArquivo(id, versao), { create: true });
    const escrita = await arq.createWritable();
    await escrita.write(video);
    await escrita.close();
    return true;
  } catch (erro) {
    console.warn('[Rebobina] Não foi possível guardar o vídeo no aparelho.', erro);
    return false;
  }
}

export async function lerMp4(id: string, versao: VersaoFita): Promise<File | null> {
  const dir = await pasta();
  if (!dir) return null;
  try {
    const arq = await dir.getFileHandle(nomeArquivo(id, versao));
    return await arq.getFile();
  } catch {
    return null;
  }
}

export async function apagarMp4s(id: string): Promise<void> {
  const dir = await pasta();
  if (!dir) return;
  for (const v of ['16:9', '9:16'] as VersaoFita[]) {
    try {
      await dir.removeEntry(nomeArquivo(id, v));
    } catch {
      // não existia
    }
  }
}
