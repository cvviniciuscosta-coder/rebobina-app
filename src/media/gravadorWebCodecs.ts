/**
 * Gravador rápido do Rebobina (Fase 2).
 *
 * - Decodifica os clipes com WebCodecs (Mediabunny), em sequência, sem "seek" por quadro.
 * - Reduz cada quadro já na decodificação (um vídeo 4K vira ~720p antes de entrar no shader).
 * - Passa pelo mesmo motor de cor da prévia e desenha o carimbo.
 * - Codifica H.264 no hardware do aparelho e o áudio em AAC (ou Opus), direto num MP4.
 * - "TV + Celular" sai num passe só: cada clipe é decodificado uma vez para os dois formatos.
 *
 * Só usa o FFmpeg.wasm para converter arquivos que o navegador não lê (ex.: .AVI antigos).
 */
import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  canEncodeVideo,
  getFirstEncodableAudioCodec,
  type InputVideoTrack,
  type WrappedCanvas,
} from 'mediabunny';
import { fetchFile } from '@ffmpeg/util';
import { type CarimboCamera, type FiltroVisual } from '../domain/fita';
import { type SegmentoCorte } from '../domain/planejador';
import { PRESETS, fatorDesgaste } from '../domain/presets';
import {
  DURACAO_FADE_OUT,
  calcularFade,
  calcularTransicao,
  efeitosDoQuadro,
  indiceSegmentoEm,
} from '../domain/acabamento';
import { MotorCor } from './motorCor';
import { desenharCarimbo, limparArquivoSeguro, obterFFmpeg } from './motorVideo';

export type FormatoSaida = '16:9' | '9:16';

const FPS = 24;
const TAMANHOS: Record<FormatoSaida, [number, number]> = {
  '16:9': [1280, 720],
  '9:16': [720, 1280],
};

export interface ParamsGravacao {
  arquivosVideo: File[];
  arquivoMusica: File;
  segmentos: SegmentoCorte[];
  formatos: FormatoSaida[];
  filtro: FiltroVisual;
  titulo: string;
  carimbo?: CarimboCamera;
  /** Onde o trecho escolhido começa dentro da música (s). */
  inicioMusica?: number;
  onProgresso?: (pct: number, msg: string) => void;
}

/** Diz se este navegador consegue gravar pelo caminho rápido. */
export async function webCodecsDisponivel(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return false;
  try {
    return await canEncodeVideo('avc', { width: 1280, height: 720 });
  } catch {
    return false;
  }
}

interface ClipeAberto {
  input: Input;
  trilha: InputVideoTrack;
  sink: CanvasSink;
  duracao: number;
}

async function abrirClipe(fonte: Blob): Promise<ClipeAberto | null> {
  try {
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(fonte) });
    const trilha = await input.getPrimaryVideoTrack();
    if (!trilha || !(await trilha.canDecode())) return null;
    const duracao = await trilha.computeDuration();
    return { input, trilha, sink: null as unknown as CanvasSink, duracao };
  } catch {
    return null;
  }
}

/**
 * Converte para H.264 um vídeo que este navegador não mostra (ex.: HEVC do iPhone no Chrome
 * do Windows, AVI antigo, MJPEG). O lado menor fica com no máximo 720 px: leve para a prévia
 * e ainda bom para a gravação final, que é em 720p.
 */
export async function converterParaH264(
  arquivo: File,
  indice: number,
  onProgresso?: (fracao: number) => void
): Promise<File> {
  const ffmpeg = await obterFFmpeg();
  const entrada = `conv_${indice}_${arquivo.name.replace(/[^\w.]/g, '_')}`;
  const saida = `conv_${indice}.mp4`;
  const aoProgresso = ({ progress }: { progress: number }) =>
    onProgresso?.(Math.max(0, Math.min(1, progress)));
  ffmpeg.on('progress', aoProgresso);
  try {
    await limparArquivoSeguro(ffmpeg, saida);
    await ffmpeg.writeFile(entrada, await fetchFile(arquivo));
    await ffmpeg.exec([
      '-i', entrada,
      '-vf', "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'",
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '21',
      '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', saida,
    ]);
    const dados = await ffmpeg.readFile(saida);
    await limparArquivoSeguro(ffmpeg, entrada);
    await limparArquivoSeguro(ffmpeg, saida);
    const nome = arquivo.name.replace(/\.[^/.]+$/, '') + '.mp4';
    return new File([dados as BlobPart], nome, { type: 'video/mp4', lastModified: arquivo.lastModified });
  } finally {
    ffmpeg.off('progress', aoProgresso);
  }
}

/** Converte com FFmpeg.wasm um vídeo que o navegador não decodifica (AVI, MJPEG...). */
async function converterLegado(
  arquivo: File,
  indice: number,
  onProgresso?: (pct: number, msg: string) => void
): Promise<Blob> {
  onProgresso?.(4, `Convertendo vídeo antigo (${arquivo.name})...`);
  const ffmpeg = await obterFFmpeg();
  const entrada = `legado_${indice}_${arquivo.name.replace(/[^\w.]/g, '_')}`;
  const saida = `legado_${indice}.mp4`;
  await limparArquivoSeguro(ffmpeg, saida);
  await ffmpeg.writeFile(entrada, await fetchFile(arquivo));
  await ffmpeg.exec([
    '-i', entrada,
    '-vf', 'scale=-2:min(720\\,ih)',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-an', saida,
  ]);
  const dados = await ffmpeg.readFile(saida);
  await limparArquivoSeguro(ffmpeg, entrada);
  await limparArquivoSeguro(ffmpeg, saida);
  return new Blob([dados as BlobPart], { type: 'video/mp4' });
}

/** Música decodificada, cortada na duração do clipe e com fade out no final. */
async function prepararAudio(
  arquivo: File,
  duracao: number,
  comFade: boolean,
  inicio = 0
): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  const original = await ctx.decodeAudioData(await arquivo.arrayBuffer());
  await ctx.close();
  const taxa = original.sampleRate;
  const offline = new OfflineAudioContext(
    Math.min(2, original.numberOfChannels),
    Math.max(1, Math.ceil(duracao * taxa)),
    taxa
  );
  const fonte = offline.createBufferSource();
  fonte.buffer = original;
  const ganho = offline.createGain();
  if (comFade) {
    const inicioFade = Math.max(0, duracao - DURACAO_FADE_OUT);
    ganho.gain.setValueAtTime(1, inicioFade);
    ganho.gain.linearRampToValueAtTime(0.0001, duracao);
  }
  fonte.connect(ganho).connect(offline.destination);
  fonte.start(0, inicio);
  return offline.startRendering();
}

export async function gravarComWebCodecs(
  params: ParamsGravacao
): Promise<Partial<Record<FormatoSaida, string>>> {
  const { arquivosVideo, arquivoMusica, segmentos, formatos, filtro, titulo, carimbo, onProgresso } =
    params;
  const inicioMusica = params.inicioMusica ?? 0;
  if (segmentos.length === 0) throw new Error('Plano de cortes vazio');

  const duracaoTotal = segmentos[segmentos.length - 1].fimNaMusica;
  const totalQuadros = Math.max(1, Math.ceil(duracaoTotal * FPS));
  const preset = PRESETS[filtro] ?? PRESETS.LIMPO;
  const desgaste = fatorDesgaste(preset, carimbo?.modoFita);

  // 1. Abre os clipes (convertendo os que o navegador não lê)
  onProgresso?.(3, 'Abrindo as fitas...');
  const clipes: (ClipeAberto | null)[] = [];
  for (let i = 0; i < arquivosVideo.length; i++) {
    let aberto = await abrirClipe(arquivosVideo[i]);
    if (!aberto) {
      const convertido = await converterLegado(arquivosVideo[i], i, onProgresso);
      aberto = await abrirClipe(convertido);
    }
    clipes.push(aberto);
  }
  if (clipes.every((c) => !c)) throw new Error('Nenhum vídeo pôde ser lido');

  // Decodifica cada clipe já reduzido, no menor tamanho que ainda cobre todos os formatos
  for (const c of clipes) {
    if (!c) continue;
    const dw = await c.trilha.getDisplayWidth();
    const dh = await c.trilha.getDisplayHeight();
    let escala = 0;
    for (const f of formatos) {
      const [w, h] = TAMANHOS[f];
      escala = Math.max(escala, w / dw, h / dh);
    }
    escala = Math.min(1, escala);
    c.sink = new CanvasSink(c.trilha, {
      width: Math.max(2, Math.round(dw * escala)),
      height: Math.max(2, Math.round(dh * escala)),
      fit: 'fill',
      poolSize: 4,
    });
  }

  // 2. Áudio
  onProgresso?.(6, 'Mixando a trilha sonora...');
  const audio = await prepararAudio(
    arquivoMusica,
    duracaoTotal,
    carimbo?.fadeInicioFim ?? true,
    inicioMusica
  );
  // Só AAC direto no navegador. Se não houver, o áudio entra depois pelo FFmpeg
  // (Opus dentro de MP4 não abre bem em todo celular e app de mensagem).
  const codecAudio = await getFirstEncodableAudioCodec(['aac'], {
    numberOfChannels: audio.numberOfChannels,
    sampleRate: audio.sampleRate,
  });

  // 3. Uma saída (canvas + motor + MP4) por formato
  const saidas = formatos.map((formato) => {
    const [w, h] = TAMANHOS[formato];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const motor = MotorCor.criar(w, h);
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target: new BufferTarget(),
    });
    // Bitrate fixo: qualidade boa e arquivo previsível (~35 MB por minuto em 720p)
    const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 4_500_000, keyFrameInterval: 2 });
    output.addVideoTrack(video, { frameRate: FPS });
    const audioSrc = codecAudio
      ? new AudioBufferSource({ codec: codecAudio, bitrate: 160_000 })
      : null;
    if (audioSrc) output.addAudioTrack(audioSrc);
    return { formato, w, h, canvas, ctx, motor, output, video, audioSrc };
  });

  for (const s of saidas) {
    await s.output.start();
    if (s.audioSrc) await s.audioSrc.add(audio);
  }

  // 4. Lista exata de pedidos de quadro por trecho (atual + cena que sai na transição),
  //    para cada trecho ser decodificado uma única vez, em ordem.
  const pedidos: number[][] = segmentos.map(() => []);
  const plano = Array.from({ length: totalQuadros }, (_, f) => {
    const t = f / FPS;
    const idx = indiceSegmentoEm(t, segmentos);
    const tr = calcularTransicao(t, segmentos, carimbo);
    const tempoNo = (i: number) => {
      const seg = segmentos[i];
      const dur = clipes[seg.clipeIndice]?.duracao ?? 0;
      return Math.max(0, Math.min(dur - 0.02, seg.inicioNoVideo + (t - seg.inicioNaMusica)));
    };
    pedidos[idx].push(tempoNo(idx));
    if (tr) pedidos[tr.indiceAnterior].push(tempoNo(tr.indiceAnterior));
    return { t, idx, tr };
  });

  const iteradores = new Map<number, AsyncGenerator<WrappedCanvas | null>>();
  const ultimoQuadro = new Map<number, HTMLCanvasElement | OffscreenCanvas>();
  const proximoQuadro = async (i: number) => {
    let it = iteradores.get(i);
    if (!it) {
      const clipe = clipes[segmentos[i].clipeIndice] ?? clipes.find(Boolean)!;
      it = clipe.sink.canvasesAtTimestamps(pedidos[i]);
      iteradores.set(i, it);
    }
    const r = await it.next();
    if (!r.done && r.value) ultimoQuadro.set(i, r.value.canvas);
    return ultimoQuadro.get(i) ?? null;
  };
  const fecharAte = async (limite: number) => {
    for (const [i, it] of iteradores) {
      if (i < limite) {
        await it.return(undefined);
        iteradores.delete(i);
        ultimoQuadro.delete(i);
      }
    }
  };

  // 5. Grava quadro a quadro
  for (let f = 0; f < totalQuadros; f++) {
    const { t, idx, tr } = plano[f];
    await fecharAte(tr ? tr.indiceAnterior : idx);

    const atual = await proximoQuadro(idx);
    const anterior = tr ? await proximoQuadro(tr.indiceAnterior) : null;
    const fade = calcularFade(t, duracaoTotal, segmentos, carimbo);

    for (const s of saidas) {
      s.ctx.fillStyle = '#050505';
      s.ctx.fillRect(0, 0, s.w, s.h);
      if (atual) {
        const fonte = atual as HTMLCanvasElement;
        const transicao = anterior && tr ? { fonte: anterior as HTMLCanvasElement, peso: tr.pesoAnterior } : undefined;
        if (s.motor && s.motor.desenhar(fonte, preset, { tempo: t, desgaste, fade, transicao, ...efeitosDoQuadro(t, segmentos, carimbo) })) {
          s.ctx.drawImage(s.motor.canvas, 0, 0, s.w, s.h);
        } else {
          desenharCover(s.ctx, fonte, s.w, s.h, 1);
          if (transicao) desenharCover(s.ctx, transicao.fonte, s.w, s.h, transicao.peso);
          if (fade < 1) {
            s.ctx.fillStyle = `rgba(0, 0, 0, ${1 - fade})`;
            s.ctx.fillRect(0, 0, s.w, s.h);
          }
        }
      }
      desenharCarimbo(s.ctx, s.w, s.h, s.formato, t, f, titulo, carimbo);
      await s.video.add(t, 1 / FPS);
    }

    if (f % 6 === 0) {
      const pct = 8 + Math.round((f / totalQuadros) * 86);
      onProgresso?.(pct, 'Gravando fita...');
    }
  }
  await fecharAte(Infinity);

  // 6. Fecha os arquivos
  onProgresso?.(96, 'Ejetando fita gravada...');
  const urls: Partial<Record<FormatoSaida, string>> = {};
  for (const s of saidas) {
    await s.output.finalize();
    let buffer: ArrayBuffer | Uint8Array = (s.output.target as BufferTarget).buffer!;
    if (!codecAudio) {
      onProgresso?.(97, 'Gravando o som da fita...');
      buffer = await adicionarAudioAac(buffer, audio, s.formato);
    }
    urls[s.formato] = URL.createObjectURL(new Blob([buffer as BlobPart], { type: 'video/mp4' }));
    s.motor?.destruir();
  }
  clipes.forEach((c) => c?.input.dispose?.());
  return urls;
}

function desenharCover(
  ctx: CanvasRenderingContext2D,
  fonte: HTMLCanvasElement,
  w: number,
  h: number,
  alpha: number
) {
  const e = Math.max(w / fonte.width, h / fonte.height);
  const dw = fonte.width * e;
  const dh = fonte.height * e;
  ctx.globalAlpha = alpha;
  ctx.drawImage(fonte, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.globalAlpha = 1;
}

/** Junta o áudio em AAC ao vídeo já pronto, sem recodificar a imagem. */
async function adicionarAudioAac(
  video: ArrayBuffer,
  audio: AudioBuffer,
  formato: FormatoSaida
): Promise<Uint8Array> {
  const ffmpeg = await obterFFmpeg();
  const sufixo = formato === '9:16' ? 'cel' : 'tv';
  const nomeVideo = `mudo_${sufixo}.mp4`;
  const nomeAudio = `trilha_${sufixo}.wav`;
  const nomeSaida = `fita_${sufixo}.mp4`;
  await ffmpeg.writeFile(nomeVideo, new Uint8Array(video));
  await ffmpeg.writeFile(nomeAudio, audioBufferParaWav(audio));
  await ffmpeg.exec([
    '-i', nomeVideo, '-i', nomeAudio,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-shortest', '-movflags', '+faststart', nomeSaida,
  ]);
  const dados = (await ffmpeg.readFile(nomeSaida)) as Uint8Array;
  await limparArquivoSeguro(ffmpeg, nomeVideo);
  await limparArquivoSeguro(ffmpeg, nomeAudio);
  await limparArquivoSeguro(ffmpeg, nomeSaida);
  return dados;
}

function audioBufferParaWav(buffer: AudioBuffer): Uint8Array {
  const canais = buffer.numberOfChannels;
  const taxa = buffer.sampleRate;
  const amostras = buffer.length;
  const bytesDados = amostras * canais * 2;
  const saida = new ArrayBuffer(44 + bytesDados);
  const v = new DataView(saida);
  const texto = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(pos + i, s.charCodeAt(i));
  };
  texto(0, 'RIFF');
  v.setUint32(4, 36 + bytesDados, true);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, canais, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * canais * 2, true);
  v.setUint16(32, canais * 2, true);
  v.setUint16(34, 16, true);
  texto(36, 'data');
  v.setUint32(40, bytesDados, true);
  const dadosCanais = Array.from({ length: canais }, (_, c) => buffer.getChannelData(c));
  let pos = 44;
  for (let i = 0; i < amostras; i++) {
    for (let c = 0; c < canais; c++) {
      const x = Math.max(-1, Math.min(1, dadosCanais[c][i]));
      v.setInt16(pos, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      pos += 2;
    }
  }
  return new Uint8Array(saida);
}
