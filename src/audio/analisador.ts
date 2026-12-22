export interface RitmoMusical {
  /** Andamento estimado em batidas por minuto. */
  bpm: number;
  /** Instantes (s) de cada batida. */
  batidas: number[];
  /** Índice, dentro de `batidas`, da primeira batida forte (o "1" do compasso). */
  faseCompasso: number;
  /** Energia relativa (0..1) a cada meio segundo, para saber onde a música é calma. */
  energia: number[];
  /** 0..1 — quão confiável é a batida detectada (música ambiente sem bateria dá baixo). */
  confianca: number;
}

export interface AnaliseMusical {
  duracaoSegundos: number;
  picosSegundos: number[];
  ritmo: RitmoMusical | null;
}

export async function analisarMusica(arquivoAudio: File): Promise<AnaliseMusical> {
  const arrayBuffer = await arquivoAudio.arrayBuffer();

  // 1. Decodifica o MP3/WAV em amostras brutas de áudio
  const audioCtx = new AudioContext();
  const bufferOriginal = await audioCtx.decodeAudioData(arrayBuffer);
  await audioCtx.close();

  const duracaoSegundos = bufferOriginal.duration;

  // 2. Usa OfflineAudioContext com filtro passa-baixa (150Hz) para destacar o grave/bumbo
  const offlineCtx = new OfflineAudioContext(
    1,
    bufferOriginal.length,
    bufferOriginal.sampleRate
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = bufferOriginal;

  const filtroGrave = offlineCtx.createBiquadFilter();
  filtroGrave.type = 'lowpass';
  filtroGrave.frequency.value = 150;

  source.connect(filtroGrave);
  filtroGrave.connect(offlineCtx.destination);
  source.start(0);

  const bufferFiltrado = await offlineCtx.startRendering();
  const amostras = bufferFiltrado.getChannelData(0);
  const sampleRate = bufferFiltrado.sampleRate;

  // 3. Divide em janelas de 50ms e calcula a energia RMS de cada janela
  const tamanhoJanela = Math.floor(sampleRate * 0.05);
  const energias: { tempo: number; valor: number }[] = [];

  for (let i = 0; i < amostras.length; i += tamanhoJanela) {
    let somaQuadrados = 0;
    const fim = Math.min(i + tamanhoJanela, amostras.length);
    for (let j = i; j < fim; j++) {
      somaQuadrados += amostras[j] * amostras[j];
    }
    const rms = Math.sqrt(somaQuadrados / (fim - i));
    energias.push({ tempo: i / sampleRate, valor: rms });
  }

  // 4. Detecta picos locais acima da média móvel (evitando picos colados < 0.35s)
  const picosSegundos: number[] = [0];
  const janelaMedia = 20; // ~1 segundo de contexto local
  let ultimoPico = 0;

  for (let i = 1; i < energias.length - 1; i++) {
    const atual = energias[i];
    if (atual.tempo - ultimoPico < 0.35) continue;

    const inicio = Math.max(0, i - janelaMedia);
    const slice = energias.slice(inicio, i + 1);
    const mediaLocal =
      slice.reduce((acc, item) => acc + item.valor, 0) / slice.length;

    const ehPicoLocal =
      atual.valor > energias[i - 1].valor &&
      atual.valor >= energias[i + 1].valor;

    if (ehPicoLocal && atual.valor > mediaLocal * 1.25 && atual.valor > 0.02) {
      picosSegundos.push(Number(atual.tempo.toFixed(2)));
      ultimoPico = atual.tempo;
    }
  }

  const ritmo = estimarRitmo(bufferOriginal);
  return { duracaoSegundos, picosSegundos, ritmo };
}

/**
 * Detecta andamento e grade de batidas:
 * 1. envelope de "ataques" (aumento de energia) a cada 10 ms;
 * 2. autocorrelação desse envelope entre 60 e 180 BPM, com preferência suave perto de 100;
 * 3. fase da grade que mais coincide com os ataques; depois, qual das 4 batidas é o "1".
 */
function estimarRitmo(buffer: AudioBuffer): RitmoMusical | null {
  const taxa = buffer.sampleRate;
  const canais = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const hop = Math.round(taxa * 0.01);
  const janela = hop * 2;
  const n = Math.floor((buffer.length - janela) / hop);
  if (n < 400) return null; // menos de ~4 s

  // Energia por quadro (mono) e fluxo de ataque
  const energia = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let soma = 0;
    const ini = i * hop;
    for (let j = ini; j < ini + janela; j += 2) {
      let x = 0;
      for (const c of canais) x += c[j];
      soma += x * x;
    }
    energia[i] = Math.log1p(1000 * Math.sqrt(soma / (janela / 2)));
  }
  const fluxo = new Float32Array(n);
  for (let i = 1; i < n; i++) fluxo[i] = Math.max(0, energia[i] - energia[i - 1]);
  // tira a média móvel (realça só os ataques)
  const media = new Float32Array(n);
  let acc = 0;
  const w = 50;
  for (let i = 0; i < n; i++) {
    acc += fluxo[i];
    if (i >= w) acc -= fluxo[i - w];
    media[i] = acc / Math.min(i + 1, w);
  }
  for (let i = 0; i < n; i++) fluxo[i] = Math.max(0, fluxo[i] - media[i]);

  // Autocorrelação nos períodos de 60–180 BPM (100–33 quadros de 10 ms)
  const lagMin = 33;
  const lagMax = 100;
  let melhorLag = 0;
  let melhorValor = 0;
  let somaValores = 0;
  const valores: number[] = [];
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let v = 0;
    for (let i = lag; i < n; i++) v += fluxo[i] * fluxo[i - lag];
    const bpm = 6000 / lag;
    const preferencia = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 100) / 0.9, 2));
    v *= preferencia;
    valores.push(v);
    somaValores += v;
    if (v > melhorValor) {
      melhorValor = v;
      melhorLag = lag;
    }
  }
  if (!melhorLag || somaValores <= 0) return null;
  const confianca = Math.min(1, (melhorValor / (somaValores / valores.length) - 1) / 1.5);

  // Refina o período com interpolação parabólica
  const k = melhorLag - lagMin;
  let periodo = melhorLag;
  if (k > 0 && k < valores.length - 1) {
    const a = valores[k - 1];
    const b = valores[k];
    const c = valores[k + 1];
    const d = a - 2 * b + c;
    if (d !== 0) periodo = melhorLag + (0.5 * (a - c)) / d;
  }
  const bpm = 6000 / periodo;

  // Fase: deslocamento que soma mais ataques na grade
  let melhorFase = 0;
  let melhorSoma = -1;
  for (let fase = 0; fase < periodo; fase++) {
    let soma = 0;
    for (let t = fase; t < n; t += periodo) soma += fluxo[Math.round(t)] ?? 0;
    if (soma > melhorSoma) {
      melhorSoma = soma;
      melhorFase = fase;
    }
  }
  const batidas: number[] = [];
  for (let t = melhorFase; t < n; t += periodo) batidas.push(Number(((t * hop) / taxa).toFixed(3)));

  // Qual das 4 batidas é o "1": a que, em média, tem mais energia
  const somas = [0, 0, 0, 0];
  batidas.forEach((b, i) => {
    const q = Math.min(n - 1, Math.round((b * taxa) / hop));
    somas[i % 4] += energia[q] + fluxo[q] * 2;
  });
  const faseCompasso = somas.indexOf(Math.max(...somas));

  // Energia por meio segundo, normalizada
  const passo = 50;
  const blocos: number[] = [];
  for (let i = 0; i < n; i += passo) {
    let s = 0;
    for (let j = i; j < Math.min(n, i + passo); j++) s += energia[j];
    blocos.push(s / passo);
  }
  const max = Math.max(...blocos);
  const min = Math.min(...blocos);
  const energiaNorm = blocos.map((x) => (max > min ? (x - min) / (max - min) : 0.5));

  return { bpm, batidas, faseCompasso, energia: energiaNorm, confianca };
}
