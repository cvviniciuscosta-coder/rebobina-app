import { type EstiloMontagem } from './fita';
import { type RitmoMusical } from '../audio/analisador';

export interface ClipeEntrada {
  indice: number;
  nome: string;
  duracao: number;
  /** Vídeo filmado em pé (mais alto que largo). */
  vertical?: boolean;
  /** Notas (0..1) de cada trecho: brilho, foco e tremor. Ver media/analiseTakes. */
  takes?: { passo: number; notas: number[] } | null;
}

/** Nota média de um trecho (média puxada pelo pior momento); 1 quando não há análise. */
function notaDoTrecho(c: ClipeEntrada, ini: number, dur: number): number {
  const a0 = c.takes;
  if (!a0 || a0.notas.length === 0) return 1;
  const a = Math.max(0, Math.floor(ini / a0.passo));
  const b = Math.min(a0.notas.length, Math.ceil((ini + dur) / a0.passo));
  if (b <= a) return a0.notas[Math.min(a, a0.notas.length - 1)] ?? 1;
  let s = 0;
  let pior = 1;
  for (let i = a; i < b; i++) {
    s += a0.notas[i];
    pior = Math.min(pior, a0.notas[i]);
  }
  return (s / (b - a)) * 0.7 + pior * 0.3;
}

export interface SegmentoCorte {
  ordem: number;
  clipeIndice: number;
  clipeNome: string;
  inicioNaMusica: number;
  fimNaMusica: number;
  duracaoCorte: number;
  inicioNoVideo: number;
  /** Duração da mistura com a cena anterior (s). Contemplativo usa dissolvências longas. */
  transicao?: number;
}


interface ConfigEstilo {
  minSeg: number;
  idealSeg: number;
  maxSeg: number;
  pularPicos: number;
}

/** Quantas batidas dura cada corte, por estilo, e o mínimo em segundos. */
const CORTE_EM_BATIDAS: Record<'FLOW' | 'PULSE' | 'MEMORY', { batidas: number; minSeg: number; passo: number }> = {
  PULSE: { batidas: 2, minSeg: 1.2, passo: 2 },
  FLOW: { batidas: 4, minSeg: 2.8, passo: 4 },
  MEMORY: { batidas: 8, minSeg: 4.5, passo: 4 },
};

/**
 * Cortes sempre em cima da batida. Flow e Memory cortam no "1" do compasso.
 * Em trechos calmos da música o corte dura o dobro; o mínimo em segundos
 * garante que música lenta (ou BPM detectado em dobro) não fique corrida.
 */
function pontosEmCompassos(
  ritmo: RitmoMusical,
  duracaoTotal: number,
  estilo: EstiloMontagem
): number[] {
  const regra = CORTE_EM_BATIDAS[estilo as 'FLOW' | 'PULSE' | 'MEMORY'] ?? CORTE_EM_BATIDAS.FLOW;
  const batidas = ritmo.batidas.filter((b) => b < duracaoTotal);
  const energiaEm = (t: number) => ritmo.energia[Math.min(ritmo.energia.length - 1, Math.floor(t * 2))] ?? 0.5;
  const pontos = [0];
  let ultimo = 0;
  let idx = regra.passo === 4 ? ritmo.faseCompasso % 4 : 0;
  // primeiro corte: o "1" de compasso depois do mínimo
  while (idx < batidas.length) {
    const calmo = energiaEm(batidas[idx]) < 0.35;
    let proximo = idx + regra.batidas * (calmo ? 2 : 1);
    while (proximo < batidas.length && batidas[proximo] - ultimo < regra.minSeg) proximo += regra.passo;
    if (proximo >= batidas.length) break;
    const t = batidas[proximo];
    if (duracaoTotal - t < regra.minSeg * 0.75) break; // não deixa um "toquinho" no fim
    pontos.push(Number(t.toFixed(2)));
    ultimo = t;
    idx = proximo;
  }
  pontos.push(Number(duracaoTotal.toFixed(2)));
  return pontos;
}

/**
 * Ritmos "soltos", medidos em clipes de referência: o corte segue a imagem e a frase,
 * não o bumbo (nas referências, a distância corte↔batida é igual à de cortes ao acaso).
 * Cada ritmo é uma distribuição de durações de cena + um perfil de transição.
 */
interface PerfilSolto {
  /** [probabilidade acumulada, mínimo, máximo] em segundos */
  duracoes: [number, number, number][];
  /** probabilidade de a troca ser uma mistura (o resto é corte seco) e a faixa de duração dela */
  mistura: { chance: number; min: number; max: number };
}

const PERFIS_SOLTOS: Partial<Record<EstiloMontagem, PerfilSolto>> = {
  // Contemplativo (mediana ~6 s): cenas que respiram, dissolvências médias e longas
  FILME: {
    duracoes: [
      [0.1, 2.5, 4],
      [0.35, 4, 6],
      [0.7, 6, 8.5],
      [0.88, 8.5, 11.5],
      [1, 11.5, 14.5],
    ],
    mistura: { chance: 1, min: 0.6, max: 1.8 },
  },
  // Passeio (mediana ~2,3 s, com planos longos): curtas e longas, dupla exposição
  PASSEIO: {
    duracoes: [
      [0.2, 0.8, 1.5],
      [0.6, 1.5, 2.8],
      [0.86, 2.8, 5],
      [1, 8, 16],
    ],
    mistura: { chance: 0.45, min: 1, max: 2.6 },
  },
  // Verão (mediana ~1,7 s): rajadas rápidas, quase sempre corte seco
  VERAO: {
    duracoes: [
      [0.3, 0.6, 1.2],
      [0.75, 1.2, 2.4],
      [0.95, 2.4, 4],
      [1, 5, 8],
    ],
    mistura: { chance: 0.12, min: 0.2, max: 0.5 },
  },
};

function pontosSoltos(duracaoTotal: number, perfil: PerfilSolto): number[] {
  const sorteio = () => {
    const r = Math.random();
    const faixa = perfil.duracoes.find(([p]) => r <= p) ?? perfil.duracoes[perfil.duracoes.length - 1];
    return faixa[1] + Math.random() * (faixa[2] - faixa[1]);
  };
  const ultimoMin = perfil.duracoes[0][1] * 2.5;
  const pontos = [0];
  let t = 0;
  while (true) {
    const alvo = t + sorteio();
    if (duracaoTotal - alvo < ultimoMin) break;
    pontos.push(Number(alvo.toFixed(2)));
    t = alvo;
  }
  pontos.push(Number(duracaoTotal.toFixed(2)));
  return pontos;
}

function transicaoSolta(perfil: PerfilSolto | undefined): number | undefined {
  if (!perfil) return undefined;
  if (Math.random() > perfil.mistura.chance) return 0; // corte seco
  return Number((perfil.mistura.min + Math.random() * (perfil.mistura.max - perfil.mistura.min)).toFixed(2));
}

function pontosPorPicos(picosSegundos: number[], duracaoTotal: number, cfg: ConfigEstilo): number[] {
  const pontosCorte: number[] = [0];
  const picosValidos = [...picosSegundos]
    .filter((p) => p > 0.8 && p < duracaoTotal - 0.8)
    .sort((a, b) => a - b);

  let ultimoCorte = 0;
  let contadorPicos = 0;

  for (const pico of picosValidos) {
    const delta = pico - ultimoCorte;
    if (delta < cfg.minSeg) continue;

    contadorPicos++;
    if (contadorPicos >= cfg.pularPicos || delta >= cfg.maxSeg) {
      pontosCorte.push(Number(pico.toFixed(2)));
      ultimoCorte = pico;
      contadorPicos = 0;
    }
  }

  // Preenche lacunas grandes caso a música tenha trechos calmos sem picos
  const pontosCompletos: number[] = [0];
  for (let i = 1; i < pontosCorte.length; i++) {
    let atual = pontosCompletos[pontosCompletos.length - 1];
    const alvo = pontosCorte[i];
    while (alvo - atual > cfg.maxSeg + 0.5) {
      atual = Number((atual + cfg.idealSeg).toFixed(2));
      if (alvo - atual >= cfg.minSeg) {
        pontosCompletos.push(atual);
      } else {
        break;
      }
    }
    pontosCompletos.push(alvo);
  }

  let cursorFinal = pontosCompletos[pontosCompletos.length - 1];
  while (duracaoTotal - cursorFinal > cfg.maxSeg) {
    cursorFinal = Number((cursorFinal + cfg.idealSeg).toFixed(2));
    if (duracaoTotal - cursorFinal >= cfg.minSeg) {
      pontosCompletos.push(cursorFinal);
    } else {
      break;
    }
  }
  pontosCompletos.push(Number(duracaoTotal.toFixed(2)));

  return pontosCompletos;
}

export function gerarPlanoDeCortes(params: {
  clipes: ClipeEntrada[];
  picosSegundos: number[];
  duracaoMusica: number;
  estilo: EstiloMontagem;
  ritmo?: RitmoMusical | null;
}): SegmentoCorte[] {
  const { clipes, picosSegundos, duracaoMusica, estilo, ritmo } = params;
  if (clipes.length === 0) return [];

  const duracaoTotal = Math.max(8, duracaoMusica || 20);

  // Define intervalos alvo por estilo musical
  const configEstilo: Record<
    EstiloMontagem,
    { minSeg: number; idealSeg: number; maxSeg: number; pularPicos: number }
  > = {
    PULSE: { minSeg: 1.2, idealSeg: 2.0, maxSeg: 3.2, pularPicos: 1 },
    FLOW: { minSeg: 2.8, idealSeg: 3.8, maxSeg: 5.5, pularPicos: 2 },
    MEMORY: { minSeg: 4.5, idealSeg: 6.5, maxSeg: 9.0, pularPicos: 3 },
    FILME: { minSeg: 4.0, idealSeg: 7.0, maxSeg: 12.0, pularPicos: 4 },
    PASSEIO: { minSeg: 1.6, idealSeg: 2.5, maxSeg: 8.0, pularPicos: 2 },
    VERAO: { minSeg: 0.8, idealSeg: 1.7, maxSeg: 3.0, pularPicos: 1 },
  };

  const cfg = configEstilo[estilo] ?? configEstilo.FLOW;

  // 1. Pontos de corte: em compassos, quando a batida foi detectada com segurança;
  //    senão, nos picos de energia (modo antigo, bom para músicas sem bateria).
  const pontosMusicais =
    PERFIS_SOLTOS[estilo]
      ? pontosSoltos(duracaoTotal, PERFIS_SOLTOS[estilo]!)
      : ritmo && ritmo.confianca >= 0.2
        ? pontosEmCompassos(ritmo, duracaoTotal, estilo)
        : null;
  const pontosCompletos = pontosMusicais ?? pontosPorPicos(picosSegundos, duracaoTotal, cfg);

  // 2. Distribui o material: cada corte vai para o clipe com mais vídeo AINDA NÃO USADO
  //    (sorteio ponderado, para "Misturar" continuar variando), num trecho inédito dele.
  //    Assim um vídeo de 3 min rende muitas cenas diferentes e um de 20 s não fica repetindo.
  const usados = new Map<number, [number, number][]>();
  clipes.forEach((c) => usados.set(c.indice, []));
  const duracaoDe = (c: ClipeEntrada) => Math.max(0.5, c.duracao || 6);
  const livre = (c: ClipeEntrada) => {
    const total = usados.get(c.indice)!.reduce((acc, [i, f]) => acc + (f - i), 0);
    return Math.max(0, duracaoDe(c) - total);
  };
  const sobrepoe = (c: ClipeEntrada, ini: number, fim: number) =>
    usados.get(c.indice)!.reduce((acc, [i, f]) => acc + Math.max(0, Math.min(f, fim) - Math.max(i, ini)), 0);

  const recentes: number[] = [];
  const segmentos: SegmentoCorte[] = [];

  for (let i = 0; i < pontosCompletos.length - 1; i++) {
    const inicioNaMusica = pontosCompletos[i];
    const fimNaMusica = pontosCompletos[i + 1];
    const duracaoCorte = Number((fimNaMusica - inicioNaMusica).toFixed(2));
    if (duracaoCorte <= 0.1) continue;

    // Peso = segundos livres (mínimo simbólico para clipes já esgotados);
    // evita o mesmo clipe duas vezes seguidas e reduz o peso de quem saiu há pouco.
    const pesos = clipes.map((c) => {
      let w = Math.max(0.05, livre(c)) + 0.5;
      const notas = c.takes?.notas;
      if (notas && notas.length) w *= 0.5 + 0.5 * (notas.reduce((x, y) => x + y, 0) / notas.length);
      if (clipes.length > 1 && recentes[recentes.length - 1] === c.indice) w = 0;
      else if (clipes.length > 2 && recentes.includes(c.indice)) w *= 0.45;
      return w;
    });
    const soma = pesos.reduce((x, y) => x + y, 0);
    let sorteio = Math.random() * soma;
    let clipe = clipes[0];
    for (let k = 0; k < clipes.length; k++) {
      sorteio -= pesos[k];
      if (sorteio <= 0) {
        clipe = clipes[k];
        break;
      }
    }

    // Trecho do clipe: candidatos espalhados por todo o vídeo; escolhe o que menos repete
    // e, entre os inéditos, um dos mais longe do que já foi usado.
    const durClipe = duracaoDe(clipe);
    const usoNoClipe = Math.min(duracaoCorte, durClipe);
    const maxInicio = Math.max(0, durClipe - usoNoClipe - 0.05);
    const passo = Math.max(0.5, usoNoClipe / 2);
    const candidatos: number[] = [];
    for (let t = Math.min(0.15, maxInicio); t <= maxInicio + 0.001; t += passo) candidatos.push(t);
    if (candidatos.length === 0) candidatos.push(0);
    const intervalos = usados.get(clipe.indice)!;
    const avaliados = candidatos.map((t) => {
      const repete = sobrepoe(clipe, t, t + usoNoClipe);
      const distancia = intervalos.length
        ? Math.min(...intervalos.map(([a0, f0]) => (t >= f0 ? t - f0 : a0 >= t + usoNoClipe ? a0 - t - usoNoClipe : 0)))
        : Math.random() * 5;
      const nota = notaDoTrecho(clipe, t, usoNoClipe);
      return { t, repete, distancia, nota };
    });
    // 1º: o que menos repete. 2º: entre os inéditos, fugir de trecho escuro/desfocado/tremido
    // e, com nota parecida, ficar longe do que já foi usado.
    const menorRepete = Math.min(...avaliados.map((a2) => a2.repete));
    let inéditos = avaliados.filter((a2) => a2.repete <= menorRepete + 0.01);
    const bons = inéditos.filter((a2) => a2.nota >= 0.4);
    if (bons.length) inéditos = bons;
    const chave = (a2: { nota: number; distancia: number }) => a2.nota * 1.6 + Math.min(a2.distancia, 30) / 30;
    inéditos.sort((x, y) => chave(y) - chave(x));
    const melhores = inéditos.slice(0, 3);
    const escolhido = melhores[Math.floor(Math.random() * melhores.length)] ?? avaliados[0];
    const inicioNoVideo = Number(escolhido.t.toFixed(2));

    intervalos.push([inicioNoVideo, inicioNoVideo + usoNoClipe]);
    recentes.push(clipe.indice);
    if (recentes.length > 2) recentes.shift();

    segmentos.push({
      ordem: segmentos.length + 1,
      clipeIndice: clipe.indice,
      clipeNome: clipe.nome,
      inicioNaMusica,
      fimNaMusica,
      duracaoCorte,
      inicioNoVideo,
      // Ritmos soltos: mistura (dissolvência / dupla exposição) ou corte seco, conforme o perfil
      transicao: transicaoSolta(PERFIS_SOLTOS[estilo]),
    });
  }

  return segmentos;
}
