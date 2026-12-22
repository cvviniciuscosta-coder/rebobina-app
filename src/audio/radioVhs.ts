/**
 * Rádio da Rebobina — chillwave / vaporwave no clima "Back to 1996".
 *
 * 74 BPM, acordes maj7/m9 em sintetizador desafinado e lavado, reverb longo,
 * caixa com eco de salão, baixo redondo, melodia lenta com delay e a fita
 * "derretendo" (wow & flutter + chiado + filtro abafado). Tudo sintetizado
 * no navegador: sem arquivo e sem direitos autorais.
 */

const BPM = 74;
const PASSOS = 16;

// Dbmaj7 → Cm7 → Bbm9 → Abmaj7(9) / Gbmaj7 → Fm9 → Ebm9 → Ab13 (progressão bem "vapor")
const ACORDES: number[][] = [
  [49, 56, 60, 63, 65], // Dbmaj7
  [48, 55, 58, 63, 67], // Cm7
  [46, 53, 56, 60, 61], // Bbm9
  [44, 51, 55, 60, 63], // Abmaj9
  [42, 49, 53, 58, 61], // Gbmaj7
  [41, 48, 51, 56, 55], // Fm9
  [39, 46, 49, 54, 53], // Ebm9
  [44, 51, 54, 60, 65], // Ab13
];
const BAIXO = [37, 36, 34, 32, 30, 29, 27, 32];
// Melodia (MIDI) por compasso: duas notas longas e uma ponte
const MELODIA: (number | null)[][] = [
  [72, null, 75, 77],
  [75, null, null, 74],
  [72, null, 70, null],
  [68, null, 70, 72],
  [70, null, 73, null],
  [72, null, 68, 67],
  [65, null, null, 68],
  [72, null, null, null],
];

const BUMBO = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const CAIXA = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const CHIMBAL = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

class RadioRebobina {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;
  private seco: GainNode | null = null;
  private envioReverb: GainNode | null = null;
  private envioDelay: GainNode | null = null;
  private wow: OscillatorNode | null = null;
  private profWow: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  private impulso: AudioBuffer | null = null;
  private fontesContinuas: AudioScheduledSourceNode[] = [];
  private tocando = false;
  private timer: number | null = null;
  private passo = 0;
  private compasso = 0;
  private proximoTempo = 0;

  estaTocando(): boolean {
    return this.tocando;
  }

  async iniciar() {
    if (this.tocando) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) this.ctx = new AudioCtx();
    const ctx = this.ctx;
    if (ctx.state === 'suspended') await ctx.resume();
    this.prepararBuffers(ctx);

    // Mestre: fita abafada + compressor, entrando devagar
    this.mestre = ctx.createGain();
    this.mestre.gain.value = 0.0001;
    this.mestre.gain.linearRampToValueAtTime(0.7, ctx.currentTime + 2.5);
    const abafado = ctx.createBiquadFilter();
    abafado.type = 'lowpass';
    abafado.frequency.value = 4200;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    this.mestre.connect(abafado).connect(comp).connect(ctx.destination);

    this.seco = ctx.createGain();
    this.seco.connect(this.mestre);

    // Reverb longo de salão
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulso;
    const retornoReverb = ctx.createGain();
    retornoReverb.gain.value = 0.55;
    this.envioReverb = ctx.createGain();
    this.envioReverb.connect(reverb).connect(retornoReverb).connect(this.mestre);

    // Delay pontuado para a melodia
    const delay = ctx.createDelay(2);
    delay.delayTime.value = (60 / BPM) * 0.75;
    const realim = ctx.createGain();
    realim.gain.value = 0.38;
    const filtroDelay = ctx.createBiquadFilter();
    filtroDelay.type = 'lowpass';
    filtroDelay.frequency.value = 2200;
    this.envioDelay = ctx.createGain();
    this.envioDelay.connect(delay);
    delay.connect(filtroDelay).connect(realim).connect(delay);
    filtroDelay.connect(this.envioReverb);
    filtroDelay.connect(this.mestre);

    // Wow & flutter: oscilação lenta de afinação aplicada a todos os osciladores
    this.wow = ctx.createOscillator();
    this.wow.frequency.value = 0.45;
    this.profWow = ctx.createGain();
    this.profWow.gain.value = 9; // cents
    this.wow.connect(this.profWow);
    this.wow.start();

    // Chiado de fita
    const chiado = ctx.createBufferSource();
    chiado.buffer = this.ruido;
    chiado.loop = true;
    const fHiss = ctx.createBiquadFilter();
    fHiss.type = 'bandpass';
    fHiss.frequency.value = 5000;
    fHiss.Q.value = 0.4;
    const gHiss = ctx.createGain();
    gHiss.gain.value = 0.018;
    chiado.connect(fHiss).connect(gHiss).connect(this.mestre);
    chiado.start();
    this.fontesContinuas = [this.wow, chiado];

    this.tocando = true;
    this.passo = 0;
    this.compasso = 0;
    this.proximoTempo = ctx.currentTime + 0.15;
    this.timer = window.setInterval(() => this.agendar(), 25);
  }

  parar() {
    this.tocando = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx && this.mestre) {
      const m = this.mestre;
      const t = this.ctx.currentTime;
      m.gain.cancelScheduledValues(t);
      m.gain.setValueAtTime(m.gain.value, t);
      m.gain.linearRampToValueAtTime(0.0001, t + 0.4);
      const fontes = this.fontesContinuas;
      setTimeout(() => {
        fontes.forEach((f) => {
          try {
            f.stop();
          } catch {
            // já parada
          }
        });
        m.disconnect();
      }, 500);
    }
    this.mestre = null;
    this.fontesContinuas = [];
  }

  async alternar() {
    if (this.tocando) this.parar();
    else await this.iniciar();
  }

  // ---------- preparação ----------

  private prepararBuffers(ctx: AudioContext) {
    if (!this.ruido) {
      const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ruido = n;
    }
    if (!this.impulso) {
      // Resposta de sala sintética: ruído estéreo com decaimento de ~3,5 s
      const dur = 3.5;
      const imp = ctx.createBuffer(2, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = imp.getChannelData(c);
        for (let i = 0; i < d.length; i++) {
          const t = i / d.length;
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
        }
      }
      this.impulso = imp;
    }
  }

  // ---------- sequenciador ----------

  private agendar() {
    if (!this.ctx || !this.tocando) return;
    const semicolcheia = 60 / BPM / 4;
    while (this.proximoTempo < this.ctx.currentTime + 0.15) {
      this.tocarPasso(this.passo, this.proximoTempo);
      this.proximoTempo += semicolcheia;
      this.passo = (this.passo + 1) % PASSOS;
      if (this.passo === 0) this.compasso++;
    }
  }

  private tocarPasso(p: number, t: number) {
    const c = this.compasso % ACORDES.length;
    const compasso = (60 / BPM) * 4;
    // Bateria entra depois de 2 compassos só de teclado (intro)
    const comBateria = this.compasso >= 2;
    if (p === 0) {
      this.pad(ACORDES[c], t, compasso);
      this.baixo(BAIXO[c], t, compasso * 0.9);
    }
    const nota = MELODIA[c][p / 4];
    if (p % 4 === 0 && nota !== null && nota !== undefined && this.compasso >= 4) {
      this.melodia(nota, t, (60 / BPM) * 1.6);
    }
    if (!comBateria) return;
    if (BUMBO[p]) this.bumbo(t);
    if (CAIXA[p]) this.caixa(t);
    if (CHIMBAL[p]) this.chimbal(t);
  }

  // ---------- instrumentos ----------

  /** Pad: duas serras desafinadas por nota, filtro que abre e fecha devagar. */
  private pad(notas: number[], t: number, dur: number) {
    const ctx = this.ctx!;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.Q.value = 0.7;
    filtro.frequency.setValueAtTime(700, t);
    filtro.frequency.linearRampToValueAtTime(1600, t + dur * 0.5);
    filtro.frequency.linearRampToValueAtTime(800, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.05, t + 0.6);
    env.gain.setValueAtTime(0.05, t + dur - 0.3);
    env.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    filtro.connect(env);
    env.connect(this.seco!);
    env.connect(this.envioReverb!);

    notas.forEach((midi) => {
      for (const desafino of [-8, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(midi);
        o.detune.value = desafino;
        this.profWow!.connect(o.detune);
        o.connect(filtro);
        o.start(t);
        o.stop(t + dur + 0.7);
      }
    });
  }

  private baixo(midi: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(midi);
    this.profWow!.connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.05, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g).connect(this.seco!);
    o.start(t);
    o.stop(t + dur + 0.15);
  }

  /** Melodia: sintetizador suave (quadrada filtrada) com vibrato, delay e reverb. */
  private melodia(midi: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = hz(midi);
    this.profWow!.connect(o.detune);
    const vib = ctx.createOscillator();
    const profVib = ctx.createGain();
    vib.frequency.value = 5;
    profVib.gain.setValueAtTime(0, t);
    profVib.gain.linearRampToValueAtTime(12, t + 0.5);
    vib.connect(profVib).connect(o.detune);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.012, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(this.seco!);
    g.connect(this.envioDelay!);
    g.connect(this.envioReverb!);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  private bumbo(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g).connect(this.seco!);
    o.start(t);
    o.stop(t + 0.5);
  }

  /** Caixa com eco de salão (o "gated reverb" que é a cara dos anos 80/90). */
  private caixa(t: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.ruido;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500;
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    n.connect(f).connect(g);
    g.connect(this.seco!);
    const envio = ctx.createGain();
    envio.gain.value = 1.4;
    g.connect(envio).connect(this.envioReverb!);
    n.start(t, Math.random());
    n.stop(t + 0.32);
  }

  private chimbal(t: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.ruido;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    n.connect(f).connect(g).connect(this.seco!);
    n.start(t, Math.random());
    n.stop(t + 0.09);
  }
}

export const radioVhs97 = new RadioRebobina();
