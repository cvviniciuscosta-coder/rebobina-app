import { type RitmoMusical } from '../audio/analisador';
import { ehIOS } from '../ui/plataforma';

export type DuracaoAlvo = 'inteira' | 60 | 30;

/**
 * Maior duração de um clipe. No iPhone é menor porque o vídeo pronto fica na memória
 * até terminar de gravar, e o Safari fecha a página se ela passar do limite dele.
 */
export const DURACAO_MAXIMA = ehIOS ? 240 : 420;

export interface Trecho {
  /** Onde o clipe começa dentro da música (s). */
  inicio: number;
  /** Duração do clipe (s). */
  duracao: number;
}

/**
 * Escolhe o trecho da música que vira clipe.
 * - "inteira": a música toda (até 3 min; acima disso termina numa batida forte perto de 3:00).
 * - 60 / 30 s: o trecho mais intenso (geralmente o refrão), começando no "1" de um compasso
 *   e terminando numa batida, para o corte final cair no tempo.
 */
export function escolherTrecho(
  alvo: DuracaoAlvo,
  duracaoMusica: number,
  picos: number[],
  ritmo: RitmoMusical | null
): Trecho {
  if (alvo === 'inteira' || duracaoMusica <= alvo + 2) {
    if (duracaoMusica <= DURACAO_MAXIMA) return { inicio: 0, duracao: duracaoMusica };
    return { inicio: 0, duracao: fimNaturalAntesDe(DURACAO_MAXIMA, picos, ritmo) };
  }

  const energiaMedia = (ini: number, fim: number) => {
    if (!ritmo || ritmo.energia.length === 0) return 0;
    const a = Math.max(0, Math.floor(ini * 2));
    const b = Math.min(ritmo.energia.length, Math.ceil(fim * 2));
    let s = 0;
    for (let i = a; i < b; i++) s += ritmo.energia[i];
    return b > a ? s / (b - a) : 0;
  };

  // Candidatos a início: o "1" de cada compasso (ou picos, sem batida clara)
  const candidatos: number[] = [];
  if (ritmo && ritmo.confianca >= 0.2) {
    for (let i = ritmo.faseCompasso; i < ritmo.batidas.length; i += 4) candidatos.push(ritmo.batidas[i]);
  } else {
    candidatos.push(...picos);
  }
  const validos = candidatos.filter((c) => c >= 0 && c + alvo <= duracaoMusica - 0.5);
  if (validos.length === 0) return { inicio: 0, duracao: Math.min(alvo, duracaoMusica) };

  let melhor = validos[0];
  let melhorNota = -Infinity;
  for (const c of validos) {
    // energia do trecho, com leve preferência por não começar no comecinho da música
    const nota = energiaMedia(c, c + alvo) + (c > 8 ? 0.02 : 0);
    if (nota > melhorNota) {
      melhorNota = nota;
      melhor = c;
    }
  }

  // Termina numa batida perto do alvo (sem passar de alvo + 1,5 s)
  let duracao: number = alvo;
  const batidas = ritmo?.batidas ?? [];
  const finais = batidas.filter((b) => b - melhor >= alvo - 2 && b - melhor <= alvo + 1.5);
  if (finais.length) duracao = finais[finais.length - 1] - melhor + 0.6;
  duracao = Math.min(duracao, duracaoMusica - melhor);
  return { inicio: Number(melhor.toFixed(3)), duracao: Number(duracao.toFixed(3)) };
}

/**
 * Música maior que o limite: termina no ponto mais calmo do último meio minuto
 * (normalmente o fim de uma frase), no início de um compasso. Assim o fade final
 * cai num respiro da música, e não no meio de um verso.
 */
function fimNaturalAntesDe(limite: number, picos: number[], ritmo: RitmoMusical | null): number {
  const janelaIni = limite - 30;
  let candidatos: number[] = [];
  if (ritmo && ritmo.confianca >= 0.2 && ritmo.batidas.length) {
    for (let i = ritmo.faseCompasso; i < ritmo.batidas.length; i += 4) {
      const b = ritmo.batidas[i];
      if (b >= janelaIni && b <= limite - 1) candidatos.push(b);
    }
  }
  if (!candidatos.length) candidatos = picos.filter((p) => p >= janelaIni && p <= limite - 1);
  if (!candidatos.length) return limite;
  if (!ritmo || !ritmo.energia.length) return candidatos[candidatos.length - 1] + 0.3;
  // Energia média nos 2 s antes de cada candidato: quanto menor, mais "fim de frase"
  const energiaAntes = (t: number) => {
    const a = Math.max(0, Math.floor((t - 2) * 2));
    const b = Math.min(ritmo.energia.length, Math.ceil(t * 2));
    let soma = 0;
    for (let i = a; i < b; i++) soma += ritmo.energia[i];
    return b > a ? soma / (b - a) : 1;
  };
  let melhor = candidatos[candidatos.length - 1];
  let melhorNota = Infinity;
  for (const c of candidatos) {
    // leve preferência por terminar mais perto do limite (aproveita mais a música)
    const nota = energiaAntes(c) - ((c - janelaIni) / 30) * 0.05;
    if (nota < melhorNota) {
      melhorNota = nota;
      melhor = c;
    }
  }
  return Number((melhor + 0.3).toFixed(3));
}

/** Recorta e desloca a análise da música para o trecho, como se ele começasse em 0. */
export function analiseDoTrecho(
  trecho: Trecho,
  picos: number[],
  ritmo: RitmoMusical | null
): { picos: number[]; ritmo: RitmoMusical | null } {
  const { inicio, duracao } = trecho;
  const fim = inicio + duracao;
  const picosT = picos.filter((p) => p >= inicio && p <= fim).map((p) => Number((p - inicio).toFixed(3)));
  if (!ritmo) return { picos: picosT, ritmo: null };
  const primeiro = ritmo.batidas.findIndex((b) => b >= inicio - 0.01);
  const batidas = ritmo.batidas
    .filter((b) => b >= inicio - 0.01 && b <= fim)
    .map((b) => Number(Math.max(0, b - inicio).toFixed(3)));
  const faseCompasso = primeiro < 0 ? 0 : (((ritmo.faseCompasso - primeiro) % 4) + 4) % 4;
  const energia = ritmo.energia.slice(Math.floor(inicio * 2), Math.ceil(fim * 2));
  return { picos: picosT, ritmo: { ...ritmo, batidas, faseCompasso, energia } };
}
