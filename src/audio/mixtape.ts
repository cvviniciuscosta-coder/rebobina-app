/**
 * Trilhas da Rebobina: instrumentais chillwave / lo-fi / synthpop dos anos 90, sintetizados
 * no próprio navegador (OfflineAudioContext). Sem arquivo e sem direitos autorais.
 *
 * Cada faixa tem ~2 min com estrutura de música — intro, verso, refrão, respiro, refrão e final —
 * para o clipe ter partes calmas e fortes (o planejador usa isso para escolher trechos e cortes).
 */

export interface FaixaMixtape {
  id: string;
  titulo: string;
  clima: string;
  bpm: number;
  /** Acordes em MIDI, um por compasso, em ciclo. */
  acordes: number[][];
  baixo: number[];
  swing: number;
  /** Instrumento principal da melodia. */
  lead: 'synth' | 'rhodes' | 'arpejo';
  brilho: number; // corte do filtro mestre (Hz)
}

export const MIXTAPE_FAIXAS: FaixaMixtape[] = [
  {
    id: 'domingo-96',
    titulo: 'Domingo de 96',
    clima: 'Chillwave lavado • 74 BPM',
    bpm: 74,
    acordes: [
      [49, 56, 60, 63, 65],
      [48, 55, 58, 63, 67],
      [46, 53, 56, 60, 61],
      [44, 51, 55, 60, 63],
    ],
    baixo: [37, 36, 34, 32],
    swing: 0,
    lead: 'synth',
    brilho: 4200,
  },
  {
    id: 'mormaco',
    titulo: 'Mormaço na Praia',
    clima: 'Lo-fi quente com Rhodes • 84 BPM',
    bpm: 84,
    acordes: [
      [53, 57, 60, 64, 67],
      [52, 55, 59, 62, 67],
      [50, 57, 60, 64, 65],
      [48, 55, 59, 62, 64],
    ],
    baixo: [41, 40, 38, 36],
    swing: 0.16,
    lead: 'rhodes',
    brilho: 4800,
  },
  {
    id: 'noite-roxa',
    titulo: 'Noite Roxa',
    clima: 'Sonho de sintetizador • 68 BPM',
    bpm: 68,
    acordes: [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 67],
      [48, 55, 59, 64, 67],
      [55, 59, 62, 64, 66],
    ],
    baixo: [45, 41, 36, 43],
    swing: 0,
    lead: 'synth',
    brilho: 3400,
  },
  {
    id: 'fliperama-97',
    titulo: 'Fliperama 97',
    clima: 'Synthpop de fliperama • 112 BPM',
    bpm: 112,
    acordes: [
      [48, 55, 60, 64],
      [43, 55, 59, 62],
      [45, 57, 60, 64],
      [41, 53, 57, 60],
    ],
    baixo: [36, 31, 33, 29],
    swing: 0,
    lead: 'arpejo',
    brilho: 6000,
  },
];

// Estrutura: [nome, compassos, intensidade 0..1]
type Parte = { compassos: number; bateria: 0 | 1 | 2; melodia: boolean; energia: number };
const ESTRUTURA: Parte[] = [
  { compassos: 4, bateria: 0, melodia: false, energia: 0.45 }, // intro
  { compassos: 8, bateria: 1, melodia: false, energia: 0.7 }, // verso
  { compassos: 8, bateria: 2, melodia: true, energia: 1 }, // refrão
  { compassos: 4, bateria: 0, melodia: true, energia: 0.5 }, // respiro
  { compassos: 8, bateria: 2, melodia: true, energia: 1 }, // refrão
  { compassos: 4, bateria: 1, melodia: false, energia: 0.55 }, // final
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function rng(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const VERSAO_TRILHAS = 'v2';
const memoria = new Map<string, File>();

async function pastaTrilhas(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    const raiz = await navigator.storage.getDirectory();
    return await raiz.getDirectoryHandle('trilhas', { create: true });
  } catch {
    return null;
  }
}

/** Gera a trilha (ou devolve a já gerada antes, guardada no aparelho). */
export async function gerarArquivoMixtape(faixa: FaixaMixtape): Promise<File> {
  const chave = `${faixa.id}-${VERSAO_TRILHAS}`;
  const naMemoria = memoria.get(chave);
  if (naMemoria) return naMemoria;
  const pasta = await pastaTrilhas();
  if (pasta) {
    try {
      const salvo = await (await pasta.getFileHandle(`${chave}.wav`)).getFile();
      if (salvo.size > 1000) {
        const arq = new File([salvo], `${faixa.titulo}.wav`, { type: 'audio/wav' });
        memoria.set(chave, arq);
        return arq;
      }
    } catch {
      // ainda não gerada
    }
  }
  const arq = await sintetizarFaixa(faixa);
  memoria.set(chave, arq);
  if (pasta) {
    try {
      const h = await pasta.getFileHandle(`${chave}.wav`, { create: true });
      const w = await h.createWritable();
      await w.write(arq);
      await w.close();
    } catch {
      // sem espaço: tudo bem, gera de novo da próxima vez
    }
  }
  return arq;
}

async function sintetizarFaixa(faixa: FaixaMixtape): Promise<File> {
  const taxa = 44100;
  const compasso = (60 / faixa.bpm) * 4;
  const totalCompassos = ESTRUTURA.reduce((a, p) => a + p.compassos, 0);
  const duracao = totalCompassos * compasso + 3; // + cauda do reverb
  const ctx = new OfflineAudioContext(2, Math.ceil(duracao * taxa), taxa);

  // ---- cadeia mestre: abafado de fita + compressor + fade final
  const mestre = ctx.createGain();
  const abafado = ctx.createBiquadFilter();
  abafado.type = 'lowpass';
  abafado.frequency.value = faixa.brilho;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  mestre.connect(abafado).connect(comp).connect(ctx.destination);
  const fimMusica = totalCompassos * compasso;
  mestre.gain.setValueAtTime(0.0001, 0);
  mestre.gain.linearRampToValueAtTime(0.75, 1.5);
  mestre.gain.setValueAtTime(0.75, fimMusica - compasso * 2);
  mestre.gain.linearRampToValueAtTime(0.0001, fimMusica + 2);

  const seco = ctx.createGain();
  seco.connect(mestre);

  // ruído e resposta de sala
  const ruido = ctx.createBuffer(1, taxa * 2, taxa);
  const dr = ruido.getChannelData(0);
  for (let i = 0; i < dr.length; i++) dr[i] = Math.random() * 2 - 1;
  const impulso = ctx.createBuffer(2, Math.floor(taxa * 3.2), taxa);
  for (let c = 0; c < 2; c++) {
    const d = impulso.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6);
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = impulso;
  const envioReverb = ctx.createGain();
  const retorno = ctx.createGain();
  retorno.gain.value = 0.5;
  envioReverb.connect(reverb).connect(retorno).connect(mestre);

  const delay = ctx.createDelay(2);
  delay.delayTime.value = (60 / faixa.bpm) * 0.75;
  const realim = ctx.createGain();
  realim.gain.value = 0.35;
  const fDelay = ctx.createBiquadFilter();
  fDelay.type = 'lowpass';
  fDelay.frequency.value = 2200;
  const envioDelay = ctx.createGain();
  envioDelay.connect(delay);
  delay.connect(fDelay).connect(realim).connect(delay);
  fDelay.connect(envioReverb);
  fDelay.connect(mestre);

  // wow & flutter
  const wow = ctx.createOscillator();
  wow.frequency.value = 0.45;
  const profWow = ctx.createGain();
  profWow.gain.value = 8;
  wow.connect(profWow);
  wow.start(0);

  // chiado de fita
  const chiado = ctx.createBufferSource();
  chiado.buffer = ruido;
  chiado.loop = true;
  const fHiss = ctx.createBiquadFilter();
  fHiss.type = 'bandpass';
  fHiss.frequency.value = 5000;
  const gHiss = ctx.createGain();
  gHiss.gain.value = 0.012;
  chiado.connect(fHiss).connect(gHiss).connect(mestre);
  chiado.start(0);

  // ---- instrumentos
  const pad = (notas: number[], t: number, dur: number, vol: number) => {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(650, t);
    f.frequency.linearRampToValueAtTime(1500, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(750, t + dur);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(0.045 * vol, t + 0.5);
    e.gain.setValueAtTime(0.045 * vol, t + dur - 0.25);
    e.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    f.connect(e);
    e.connect(seco);
    e.connect(envioReverb);
    for (const m of notas) {
      for (const des of [-8, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = des;
        profWow.connect(o.detune);
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.6);
      }
    }
  };

  const rhodes = (notas: number[], t: number, dur: number, vol: number) => {
    const saida = ctx.createGain();
    saida.connect(seco);
    saida.connect(envioReverb);
    notas.forEach((m, i) => {
      const ini = t + i * 0.012;
      const f = hz(m);
      const p = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const pm = ctx.createGain();
      const e = ctx.createGain();
      p.frequency.value = f;
      mod.frequency.value = f;
      pm.gain.setValueAtTime(f * 1.5, ini);
      pm.gain.exponentialRampToValueAtTime(f * 0.15, ini + 0.6);
      mod.connect(pm).connect(p.frequency);
      e.gain.setValueAtTime(0.0001, ini);
      e.gain.linearRampToValueAtTime(0.05 * vol, ini + 0.01);
      e.gain.exponentialRampToValueAtTime(0.018 * vol, ini + 0.4);
      e.gain.exponentialRampToValueAtTime(0.0005, ini + dur + 0.4);
      p.connect(e).connect(saida);
      p.start(ini);
      mod.start(ini);
      p.stop(ini + dur + 0.5);
      mod.stop(ini + dur + 0.5);
    });
  };

  const baixo = (m: number, t: number, dur: number) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.05, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g).connect(seco);
    o.start(t);
    o.stop(t + dur + 0.15);
  };

  const melodia = (m: number, t: number, dur: number, tipo: FaixaMixtape['lead']) => {
    const o = ctx.createOscillator();
    o.type = tipo === 'arpejo' ? 'square' : tipo === 'rhodes' ? 'triangle' : 'square';
    o.frequency.value = hz(m);
    profWow.connect(o.detune);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = tipo === 'arpejo' ? 2600 : 1400;
    const g = ctx.createGain();
    const vol = tipo === 'arpejo' ? 0.022 : 0.032;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(seco);
    g.connect(envioDelay);
    g.connect(envioReverb);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  const bumbo = (t: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(100, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g).connect(seco);
    o.start(t);
    o.stop(t + 0.45);
  };
  const caixa = (t: number) => {
    const n = ctx.createBufferSource();
    n.buffer = ruido;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1600;
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    n.connect(f).connect(g);
    g.connect(seco);
    const ev = ctx.createGain();
    ev.gain.value = 1.3;
    g.connect(ev).connect(envioReverb);
    n.start(t, Math.random());
    n.stop(t + 0.3);
  };
  const chimbal = (t: number, v: number) => {
    const n = ctx.createBufferSource();
    n.buffer = ruido;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    n.connect(f).connect(g).connect(seco);
    n.start(t, Math.random());
    n.stop(t + 0.08);
  };

  // ---- partitura
  const aleatorio = rng(faixa.bpm * 97 + faixa.titulo.length);
  const semicolcheia = 60 / faixa.bpm / 4;
  let c0 = 0;
  for (const parte of ESTRUTURA) {
    for (let k = 0; k < parte.compassos; k++) {
      const n = c0 + k;
      const t = n * compasso;
      const acorde = faixa.acordes[n % faixa.acordes.length];
      if (faixa.lead === 'rhodes') rhodes(acorde, t, compasso * 0.95, parte.energia);
      else pad(acorde, t, compasso, 0.7 + parte.energia * 0.3);
      if (parte.bateria > 0 || parte.energia > 0.5) baixo(faixa.baixo[n % faixa.baixo.length], t, compasso * 0.9);

      for (let p = 0; p < 16; p++) {
        const ts = t + p * semicolcheia + (p % 2 === 1 ? semicolcheia * faixa.swing : 0);
        if (parte.bateria >= 1) {
          if (p === 0 || p === 10 || (faixa.bpm > 100 && p === 8)) bumbo(ts);
          if (p === 4 || p === 12) caixa(ts);
        }
        if (parte.bateria === 2 && p % 2 === 0) chimbal(ts, p % 4 === 0 ? 0.035 : 0.022);
        if (parte.bateria === 1 && p % 4 === 2) chimbal(ts, 0.02);
        if (faixa.lead === 'arpejo' && parte.energia > 0.6 && p % 2 === 0) {
          melodia(acorde[(p / 2) % acorde.length] + 12, ts, semicolcheia * 1.8, 'arpejo');
        }
      }

      if (parte.melodia && faixa.lead !== 'arpejo') {
        // melodia simples sobre as notas do acorde, duas a três notas longas por compasso
        const quantas = aleatorio() < 0.5 ? 2 : 3;
        for (let q = 0; q < quantas; q++) {
          const nota = acorde[Math.floor(aleatorio() * acorde.length)] + (aleatorio() < 0.6 ? 12 : 0);
          const tq = t + (q * compasso) / quantas;
          melodia(Math.min(nota, 84), tq, (compasso / quantas) * 0.9, faixa.lead);
        }
      }
    }
    c0 += parte.compassos;
  }

  const buffer = await ctx.startRendering();
  return new File([audioBufferParaWav(buffer)], `${faixa.titulo}.wav`, { type: 'audio/wav' });
}

function audioBufferParaWav(buffer: AudioBuffer): Blob {
  const canais = buffer.numberOfChannels;
  const taxa = buffer.sampleRate;
  const bytes = buffer.length * canais * 2;
  const ab = new ArrayBuffer(44 + bytes);
  const v = new DataView(ab);
  const txt = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  txt(0, 'RIFF');
  v.setUint32(4, 36 + bytes, true);
  txt(8, 'WAVE');
  txt(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, canais, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * canais * 2, true);
  v.setUint16(32, canais * 2, true);
  v.setUint16(34, 16, true);
  txt(36, 'data');
  v.setUint32(40, bytes, true);
  const dados = Array.from({ length: canais }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < canais; c++) {
      const s = Math.max(-1, Math.min(1, dados[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
