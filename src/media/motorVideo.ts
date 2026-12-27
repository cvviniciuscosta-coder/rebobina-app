import { aspectoDaJanela } from '../domain/acabamento';
import { desenharTextoVcr, larguraTextoVcr } from './fonteVcr';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
// Core do FFmpeg empacotado junto com o app: funciona offline, sem depender do unpkg.
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import {
  type AspectoVideo,
  type CarimboCamera,
  FILTROS_INFO,
  type FiltroVisual,
} from '../domain/fita';
import { type SegmentoCorte } from '../domain/planejador';
import { PRESETS, fatorDesgaste } from '../domain/presets';
import { calcularFade, calcularTransicao, efeitosDoQuadro } from '../domain/acabamento';
import { MotorCor } from './motorCor';

let ffmpegInstancia: FFmpeg | null = null;

export async function obterFFmpeg(
  onProgresso?: (pct: number, msg: string) => void
): Promise<FFmpeg> {
  if (ffmpegInstancia && ffmpegInstancia.loaded) {
    return ffmpegInstancia;
  }

  onProgresso?.(8, 'Carregando motor de fita magnética...');
  const ffmpeg = new FFmpeg();
  await ffmpeg.load({ coreURL, wasmURL });

  ffmpegInstancia = ffmpeg;
  return ffmpeg;
}

export async function limparArquivoSeguro(ffmpeg: FFmpeg, nome: string) {
  try {
    await ffmpeg.deleteFile(nome);
  } catch {
    // ignora
  }
}

function formatarTimecode(seg: number): string {
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  const s = Math.floor(seg % 60);
  return [
    String(h).padStart(2, '0'),
    String(m).padStart(2, '0'),
    String(s).padStart(2, '0'),
  ].join(':');
}

let imagemLogo: HTMLImageElement | null = null;
let promessaLogo: Promise<void> | null = null;

/** Carrega o logo da assinatura (uma vez). Chame antes de gravar para ele já estar pronto. */
export function carregarLogoAssinatura(): Promise<void> {
  if (promessaLogo) return promessaLogo;
  promessaLogo = new Promise<void>((resolve) => {
    if (typeof Image === 'undefined') return resolve();
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      imagemLogo = img;
      resolve();
    };
    img.onerror = () => resolve();
    img.src = '/assinatura.png';
  });
  return promessaLogo;
}

function logoAssinatura(): HTMLImageElement | null {
  if (!imagemLogo) void carregarLogoAssinatura();
  return imagemLogo;
}

/** Desenha o visor do videocassete (PLAY, SP, contador) e a abertura com título e data. */
export function desenharCarimbo(
  ctx: CanvasRenderingContext2D,
  largura: number,
  altura: number,
  _formato: AspectoVideo,
  t: number,
  frame: number,
  titulo: string,
  carimbo?: CarimboCamera,
  duracaoTotal = 0
) {
  // Tremidinha de fita: o visor balança um pixel de vez em quando
  const jitterX = Math.sin(frame * 1.9) * 0.6 + (frame % 7 === 0 ? 0.8 : 0);
  const jitterY = Math.cos(frame * 2.3) * 0.5;

  // O visor fica DENTRO da imagem: com janela 4:3 ou cinema, ele acompanha o retângulo da imagem
  const aj = aspectoDaJanela(carimbo);
  let rw = largura;
  let rh = altura;
  if (aj) {
    if (largura / altura > aj) rw = altura * aj;
    else rh = largura / aj;
  }
  const rx = (largura - rw) / 2;
  const ry = (altura - rh) / 2;
  // Altura das letras proporcional à imagem: imagem menor, letra menor
  const lado = Math.min(rw, rh);
  const status = (carimbo?.statusTexto || 'PLAY').toUpperCase();
  const modo = (carimbo?.modoFita || 'SP').toUpperCase();

  if (carimbo?.ativo) {
    // SP / PLAY empilhados no alto à direita, contador com quadros embaixo à esquerda
    const a = Math.round(lado * (carimbo.visorDiscreto ? 0.032 : 0.05));
    const mx = rx + Math.round(rw * 0.055);
    const my = ry + Math.round(rh * 0.075);
    const direita = rx + rw - Math.round(rw * 0.055);
    const baixo = ry + rh - Math.round(rh * 0.075);
    const quadros = String(Math.floor((t * 24) % 24)).padStart(2, '0');
    const tc = `${formatarTimecode(t)}:${quadros}`;
    desenharTextoVcr(ctx, modo, direita + jitterX, my + a / 2 + jitterY, a, 'right', 0.9);
    desenharTextoVcr(ctx, status, direita + jitterX, my + a * 1.95 + jitterY, a, 'right', 0.9);
    desenharTextoVcr(ctx, tc, mx + jitterX, baixo - a / 2 + jitterY, a * 0.82, 'left', 0.88);
  }

  // Assinatura no fim: "gravado no" + o logo como marca d'água + o endereço do app
  if (carimbo && carimbo.assinatura !== false && duracaoTotal > 6 && t > duracaoTotal - 3.2) {
    const alpha = Math.min(1, (t - (duracaoTotal - 3.2)) / 0.5);
    const a = Math.round(lado * 0.034);
    const cx = rx + rw / 2 + jitterX;
    const cy = ry + rh / 2 + jitterY;
    const larguraLogo = Math.min(rw * 0.46, lado * 0.62);
    const logo = logoAssinatura();
    if (logo) {
      const alturaLogo = (larguraLogo * logo.naturalHeight) / logo.naturalWidth;
      desenharTextoVcr(ctx, 'GRAVADO NO', cx, cy - alturaLogo / 2 - a * 1.1, a, 'center', 0.85 * alpha);
      ctx.save();
      // "screen": o fundo preto do logo some e só as cores aparecem, como luz projetada
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.9 * alpha;
      ctx.drawImage(logo, cx - larguraLogo / 2, cy - alturaLogo / 2, larguraLogo, alturaLogo);
      ctx.restore();
      desenharTextoVcr(ctx, 'REBOBINA-APP.NETLIFY.APP', cx, cy + alturaLogo / 2 + a * 1.1, Math.round(a * 0.75), 'center', 0.75 * alpha);
    } else {
      desenharTextoVcr(ctx, 'GRAVADO NO REBOBINA', cx, cy - a * 0.6, Math.round(a * 1.4), 'center', 0.92 * alpha);
      desenharTextoVcr(ctx, 'REBOBINA-APP.NETLIFY.APP', cx, cy + a * 1.2, Math.round(a * 0.75), 'center', 0.75 * alpha);
    }
  }

  // Abertura: título grande no meio, como o videocassete escrevendo na tela
  if (carimbo?.mostrarAbertura && t <= 3.8) {
    const alpha = t > 3.1 ? Math.max(0, 1 - (t - 3.1) / 0.7) : 1;
    const txt = titulo.toUpperCase();
    let a = Math.round(lado * 0.105);
    const maxLarg = rw * 0.86;
    const larg = larguraTextoVcr(txt, a);
    if (larg > maxLarg) a = Math.max(Math.round(lado * 0.04), Math.floor((a * maxLarg) / larg));
    const sub = carimbo.dataLugarTexto?.trim() ? carimbo.dataLugarTexto.toUpperCase() : '';
    let aSub = Math.round(Math.min(a * 0.5, lado * 0.05));
    const largSub = larguraTextoVcr(sub, aSub);
    if (sub && largSub > maxLarg) aSub = Math.max(6, Math.floor((aSub * maxLarg) / largSub));
    const cx = rx + rw / 2 + jitterX;
    const vao = a * 0.5;
    const cy = ry + rh / 2 + jitterY - (sub ? (vao + aSub) / 2 : 0);
    desenharTextoVcr(ctx, txt, cx, cy, a, 'center', 0.95 * alpha);
    if (sub) desenharTextoVcr(ctx, sub, cx, cy + a / 2 + vao + aSub / 2, aSub, 'center', 0.85 * alpha);
  }
}

/** Posiciona o vídeo no tempo pedido e espera o quadro ficar pronto. */
function posicionar(vid: HTMLVideoElement, tempo: number): Promise<void> {
  if (vid.readyState < 2) return Promise.resolve();
  const alvo = Math.max(0, tempo);
  if (Math.abs(vid.currentTime - alvo) < 0.001 && !vid.seeking) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let finalizado = false;
    const concluir = () => {
      if (!finalizado) {
        finalizado = true;
        vid.removeEventListener('seeked', concluir);
        resolve();
      }
    };
    vid.addEventListener('seeked', concluir);
    vid.currentTime = alvo;
    setTimeout(concluir, 400);
  });
}

/** Plano B: gravação antiga (quadros JPEG + FFmpeg.wasm). Usada quando não há WebCodecs. */
export async function renderizarVideoclipe(params: {
  arquivosVideo: File[];
  arquivoMusica: File;
  segmentos: SegmentoCorte[];
  formato: AspectoVideo;
  filtro: FiltroVisual;
  titulo: string;
  carimbo?: CarimboCamera;
  inicioMusica?: number;
  onProgresso?: (pct: number, msg: string) => void;
}): Promise<string> {
  await carregarLogoAssinatura();
  const {
    arquivosVideo,
    arquivoMusica,
    segmentos,
    formato,
    filtro,
    titulo,
    carimbo,
    onProgresso,
  } = params;

  const ffmpeg = await obterFFmpeg(onProgresso);

  const largura = formato === '9:16' ? 540 : 960;
  const altura = formato === '9:16' ? 960 : 540;
  const fps = 24;
  const duracaoTotal = segmentos[segmentos.length - 1]?.fimNaMusica ?? 15;
  const totalFrames = Math.max(1, Math.ceil(duracaoTotal * fps));

  // Prepara elementos <video> para leitura rápida quadro a quadro no Canvas
  const urlsVideos = arquivosVideo.map((f) => URL.createObjectURL(f));
  const elementosVideo = await Promise.all(
    urlsVideos.map(
      (url) =>
        new Promise<HTMLVideoElement>((resolve) => {
          const v = document.createElement('video');
          v.src = url;
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          v.onloadeddata = () => resolve(v);
          v.onerror = () => resolve(v);
        })
    )
  );

  // Se houver algum .avi que o navegador não decodifique nativamente, converte antes via FFmpeg
  for (let i = 0; i < arquivosVideo.length; i++) {
    const v = elementosVideo[i];
    if (!v.videoWidth || !v.videoHeight) {
      onProgresso?.(12, `Convertendo vídeo antigo (${arquivosVideo[i].name})...`);
      const inName = `legacy_${i}.avi`;
      const outName = `legacy_${i}.mp4`;
      await limparArquivoSeguro(ffmpeg, inName);
      await limparArquivoSeguro(ffmpeg, outName);
      await ffmpeg.writeFile(inName, await fetchFile(arquivosVideo[i]));
      await ffmpeg.exec([
        '-threads',
        '1',
        '-i',
        inName,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-an',
        outName,
      ]);
      const dataConv = await ffmpeg.readFile(outName);
      await limparArquivoSeguro(ffmpeg, inName);
      await limparArquivoSeguro(ffmpeg, outName);

      URL.revokeObjectURL(urlsVideos[i]);
            const novoUrl = URL.createObjectURL(new Blob([dataConv as BlobPart], { type: 'video/mp4' }));

      urlsVideos[i] = novoUrl;
      elementosVideo[i] = await new Promise<HTMLVideoElement>((resolve) => {
        const nv = document.createElement('video');
        nv.src = novoUrl;
        nv.muted = true;
        nv.playsInline = true;
        nv.onloadeddata = () => resolve(nv);
        nv.onerror = () => resolve(nv);
      });
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d')!;

  const filtroInfo = FILTROS_INFO[filtro] ?? FILTROS_INFO.LIMPO;
  const preset = PRESETS[filtro] ?? PRESETS.LIMPO;
  const desgaste = fatorDesgaste(preset, carimbo?.modoFita);
  // Motor WebGL2 (mesmo da prévia). Se não houver WebGL2, cai no plano B em Canvas 2D.
  const motor = MotorCor.criar(largura, altura);

  onProgresso?.(18, 'Gravando cenas, filtros e carimbo na fita...');

  // Gera os quadros JPEG numerados com filtro + scanlines + OSD + tremidinha gravados na imagem
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / fps;

    if (frame % 12 === 0) {
      const pct = 18 + Math.round((frame / totalFrames) * 62);
      onProgresso?.(pct, `Gravando fita... (${Math.min(100, Math.round((frame / totalFrames) * 100))}%)`);
    }

    let seg = segmentos.find((s) => t >= s.inicioNaMusica && t < s.fimNaMusica);
    if (!seg) seg = segmentos[segmentos.length - 1];

    const vid = elementosVideo[seg.clipeIndice] ?? elementosVideo[0];
    const deslocamento = Math.max(0, t - seg.inicioNaMusica);
    const durVid = Math.max(0.5, vid.duration || 6);
    const tempoAlvo = Math.min(durVid - 0.05, (seg.inicioNoVideo + deslocamento) % durVid);

    await posicionar(vid, tempoAlvo);

    // Transição suave: a cena que sai é posicionada também, para ser misturada
    const tr = calcularTransicao(t, segmentos, carimbo);
    let vidAnterior: HTMLVideoElement | null = null;
    if (tr) {
      const segAnt = segmentos[tr.indiceAnterior];
      const candidato = elementosVideo[segAnt.clipeIndice];
      if (candidato && candidato !== vid && candidato.videoWidth) {
        const durAnt = Math.max(0.5, candidato.duration || 6);
        const alvoAnt = Math.min(durAnt - 0.05, segAnt.inicioNoVideo + (t - segAnt.inicioNaMusica));
        await posicionar(candidato, alvoAnt);
        vidAnterior = candidato;
      }
    }

    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, largura, altura);

    // 1. Quadro tratado pelo motor de cor (filtro + fade + transição, idêntico à prévia)
    const fade = calcularFade(t, duracaoTotal, segmentos, carimbo);
    if (vid.videoWidth && vid.videoHeight) {
      const transicao =
        vidAnterior && tr ? { fonte: vidAnterior, peso: tr.pesoAnterior } : undefined;
      if (motor && motor.desenhar(vid, preset, { tempo: t, desgaste, fade, transicao, ...efeitosDoQuadro(t, segmentos, carimbo) })) {
        ctx.drawImage(motor.canvas, 0, 0, largura, altura);
      } else {
        ctx.save();
        ctx.filter = filtroInfo.cssFiltro;
        const escala = Math.max(largura / vid.videoWidth, altura / vid.videoHeight);
        const dw = vid.videoWidth * escala;
        const dh = vid.videoHeight * escala;
        ctx.drawImage(vid, (largura - dw) / 2, (altura - dh) / 2, dw, dh);
        if (vidAnterior && tr) {
          const ea = Math.max(largura / vidAnterior.videoWidth, altura / vidAnterior.videoHeight);
          const aw = vidAnterior.videoWidth * ea;
          const ah = vidAnterior.videoHeight * ea;
          ctx.globalAlpha = tr.pesoAnterior;
          ctx.drawImage(vidAnterior, (largura - aw) / 2, (altura - ah) / 2, aw, ah);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        if (fade < 1) {
          ctx.fillStyle = `rgba(0, 0, 0, ${1 - fade})`;
          ctx.fillRect(0, 0, largura, altura);
        }
      }
    }

    desenharCarimbo(ctx, largura, altura, formato, t, frame, titulo, carimbo, duracaoTotal);

    const blobFrame = await new Promise<Blob>((res) =>
      canvas.toBlob((b) => res(b!), 'image/jpeg', 0.86)
    );
    const nomeFrame = `f_${String(frame).padStart(5, '0')}.jpg`;
    await ffmpeg.writeFile(nomeFrame, new Uint8Array(await blobFrame.arrayBuffer()));
  }

  urlsVideos.forEach((u) => URL.revokeObjectURL(u));
  motor?.destruir();

  onProgresso?.(84, 'Mixando trilha sonora e finalizando MP4...');
  const extMusica = arquivoMusica.name.split('.').pop() || 'mp3';
  const nomeMusicaFs = `trilha_in.${extMusica}`;
  await limparArquivoSeguro(ffmpeg, nomeMusicaFs);
  await limparArquivoSeguro(ffmpeg, 'fita_pronta.mp4');
  await ffmpeg.writeFile(nomeMusicaFs, await fetchFile(arquivoMusica));

  await ffmpeg.exec([
    '-threads',
    '1',
    '-framerate',
    String(fps),
    '-i',
    'f_%05d.jpg',
    '-ss',
    String((params.inicioMusica ?? 0).toFixed(3)),
    '-i',
    nomeMusicaFs,
    '-t',
    String(duracaoTotal.toFixed(2)),
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-shortest',
    'fita_pronta.mp4',
  ]);

  onProgresso?.(96, 'Ejetando fita gravada...');
  const dados = await ffmpeg.readFile('fita_pronta.mp4');

  // Limpa memória virtual
  for (let frame = 0; frame < totalFrames; frame++) {
    await limparArquivoSeguro(ffmpeg, `f_${String(frame).padStart(5, '0')}.jpg`);
  }
  await limparArquivoSeguro(ffmpeg, nomeMusicaFs);
  await limparArquivoSeguro(ffmpeg, 'fita_pronta.mp4');

    const blobFinal = new Blob([dados as BlobPart], { type: 'video/mp4' });


  return URL.createObjectURL(blobFinal);
}
