/**
 * Letra de visor de videocassete (OSD), desenhada à mão em pixels de 5×7.
 * É a mesma fonte na prévia do Estúdio e no vídeo gravado.
 */

type Glifo = string[]; // 7 linhas; '#' acende o pixel

const G: Record<string, Glifo> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ':': ['...', '...', '.#.', '...', '...', '.#.', '...'],
  '·': ['...', '...', '...', '.#.', '...', '...', '...'],
  '•': ['...', '...', '.#.', '###', '.#.', '...', '...'],
  '°': ['.#.', '#.#', '.#.', '...', '...', '...', '...'],
  '"': ['#.#', '#.#', '...', '...', '...', '...', '...'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '.': ['..', '..', '..', '..', '..', '##', '##'],
  ',': ['..', '..', '..', '..', '##', '##', '.#'],
  '-': ['....', '....', '....', '####', '....', '....', '....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '(': ['..#', '.#.', '#..', '#..', '#..', '.#.', '..#'],
  ')': ['#..', '.#.', '..#', '..#', '..#', '.#.', '#..'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '▶': ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  '■': ['.....', '#####', '#####', '#####', '#####', '#####', '.....'],
  '‖': ['.....', '##.##', '##.##', '##.##', '##.##', '##.##', '.....'],
  '♪': ['..##.', '..#.#', '..#..', '..#..', '###..', '###..', '.....'],
};
G['Ø'] = G['0'];
// O zero do visor é liso, sem risco (como nos videocassetes)
G['0'] = G['O'];

const ACENTOS: Record<string, [string, string[]]> = {
  'Á': ['A', ['...#.', '..#..']],
  'À': ['A', ['.#...', '..#..']],
  'Â': ['A', ['..#..', '.#.#.']],
  'Ã': ['A', ['.#..#', '#.##.']],
  'É': ['E', ['...#.', '..#..']],
  'Ê': ['E', ['..#..', '.#.#.']],
  'Í': ['I', ['...#.', '..#..']],
  'Ó': ['O', ['...#.', '..#..']],
  'Ô': ['O', ['..#..', '.#.#.']],
  'Õ': ['O', ['.#..#', '#.##.']],
  'Ú': ['U', ['...#.', '..#..']],
  'Ü': ['U', ['.#.#.', '.....']],
  'Ñ': ['N', ['.#..#', '#.##.']],
};

const ALTURA_CAIXA = 11; // 2 linhas de acento + 7 + 2 de cedilha
const TOPO = 2;

function glifoCompleto(ch: string): { linhas: string[]; largura: number } {
  if (ch === ' ') return { linhas: Array(ALTURA_CAIXA).fill('...'), largura: 3 };
  let base = G[ch];
  let cima: string[] | null = null;
  let baixo: string[] | null = null;
  if (!base && ACENTOS[ch]) {
    base = G[ACENTOS[ch][0]];
    cima = ACENTOS[ch][1];
  }
  if (!base && ch === 'Ç') {
    base = G.C;
    baixo = ['..#..', '.##..'];
  }
  if (!base) {
    const sem = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    base = G[sem] ?? G['?'];
  }
  const w = base[0].length;
  const vazio = '.'.repeat(w);
  const linhas = [...(cima ?? [vazio, vazio]), ...base, ...(baixo ?? [vazio, vazio])];
  return { linhas, largura: w };
}

/** Desenha o texto em pixels numa tela pequena (1 pixel do glifo = `escala` px). */
function rasterizar(texto: string, escala: number, cor: string): HTMLCanvasElement {
  const glifos = [...texto].map(glifoCompleto);
  const colunas = glifos.reduce((s, g) => s + g.largura + 1, 0) - 1;
  const margem = 3;
  const c = document.createElement('canvas');
  c.width = Math.max(1, (colunas + margem * 2) * escala);
  c.height = (ALTURA_CAIXA + margem * 2) * escala;
  const g = c.getContext('2d')!;
  g.fillStyle = cor;
  let x = margem;
  for (const gl of glifos) {
    gl.linhas.forEach((linha, y) => {
      for (let i = 0; i < linha.length; i++) {
        if (linha[i] === '#') g.fillRect((x + i) * escala, (y + margem) * escala, escala, escala);
      }
    });
    x += gl.largura + 1;
  }
  return c;
}

const cache = new Map<string, { branco: HTMLCanvasElement; vermelho: HTMLCanvasElement; ciano: HTMLCanvasElement; sombra: HTMLCanvasElement; halo: HTMLCanvasElement; colunas: number }>();

function camadas(texto: string) {
  let c = cache.get(texto);
  if (c) return c;
  const colunas = [...texto].map(glifoCompleto).reduce((s, g) => s + g.largura + 1, 0) - 1;
  c = {
    branco: rasterizar(texto, 3, '#f4f2fa'),
    vermelho: rasterizar(texto, 3, '#ff3d6e'),
    ciano: rasterizar(texto, 3, '#3de0ff'),
    sombra: rasterizar(texto, 3, '#000'),
    halo: rasterizar(texto, 1, '#e9e4ff'),
    colunas,
  };
  if (cache.size > 80) cache.delete(cache.keys().next().value as string);
  cache.set(texto, c);
  return c;
}

/**
 * Escreve como o visor do videocassete.
 * `altura` é a altura das letras maiúsculas em px; `y` é o meio da linha.
 */
export function desenharTextoVcr(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  altura: number,
  alinhamento: 'left' | 'center' | 'right' = 'left',
  opacidade = 0.9
) {
  if (!texto || opacidade <= 0.01) return;
  const t = texto.toUpperCase();
  const cam = camadas(t);
  const u = altura / 7; // tamanho de um pixel do glifo
  const largura = cam.colunas * u;
  let x0 = alinhamento === 'center' ? x - largura / 2 : alinhamento === 'right' ? x - largura : x;
  // A caixa desenhada tem margem de 3 e o topo do maiúsculo começa na linha 2
  const margem = 3;
  x0 -= margem * u;
  const y0 = y - altura / 2 - (TOPO + margem) * u;
  const W = cam.branco.width / 3 * u;
  const H = cam.branco.height / 3 * u;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Sombra escura sob as letras, como o visor gravado por cima da imagem
  ctx.globalAlpha = 0.45 * opacidade;
  ctx.drawImage(cam.sombra, x0 + u * 0.55, y0 + u * 0.55, W, H);

  // Brilho que vaza (bloom do tubo)
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.22 * opacidade;
  ctx.drawImage(cam.halo, x0 - u * 0.9, y0 - u * 0.7, W + u * 1.8, H + u * 1.4);
  ctx.globalAlpha = 0.16 * opacidade;
  ctx.drawImage(cam.halo, x0 - u * 2, y0 - u * 1.4, W + u * 4, H + u * 2.8);
  ctx.globalCompositeOperation = 'source-over';

  // Franja de cor da fita (vermelho para a esquerda, ciano para a direita)
  ctx.globalAlpha = 0.5 * opacidade;
  ctx.drawImage(cam.vermelho, x0 - u * 0.38, y0, W, H);
  ctx.drawImage(cam.ciano, x0 + u * 0.38, y0, W, H);

  // Letra principal, com as bordas levemente amolecidas
  ctx.globalAlpha = 0.95 * opacidade;
  ctx.drawImage(cam.branco, x0, y0, W, H);
  // Rastro horizontal do cabeçote
  ctx.globalAlpha = 0.28 * opacidade;
  ctx.drawImage(cam.branco, x0 + u * 0.55, y0, W, H);
  ctx.restore();
}

/** Largura que o texto ocupa, em px, para a altura de letra dada. */
export function larguraTextoVcr(texto: string, altura: number): number {
  const colunas = [...texto.toUpperCase()].map(glifoCompleto).reduce((s, g) => s + g.largura + 1, 0) - 1;
  return (colunas * altura) / 7;
}
