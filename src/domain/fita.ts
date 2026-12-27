export type EstiloMontagem = 'FILME' | 'PASSEIO' | 'VERAO' | 'FLOW' | 'PULSE' | 'MEMORY';

/** Ritmos mostrados no Estúdio, na ordem. (MEMORY fica só para fitas antigas.) */
export const ORDEM_RITMOS: EstiloMontagem[] = ['FILME', 'PASSEIO', 'VERAO', 'FLOW', 'PULSE'];
export type AspectoVideo = '16:9' | '9:16' | 'AMBOS';
export type FiltroVisual =
  | 'VHS_94'
  | 'HANDYCAM'
  | 'CYBERSHOT'
  | 'DESCARTAVEL'
  | 'SUPER8'
  | 'SOL'
  | 'PRETOBRANCO'
  | 'LIMPO';

/** Ordem de exibição dos estilos na interface. */
export const ORDEM_FILTROS: FiltroVisual[] = [
  'VHS_94',
  'HANDYCAM',
  'CYBERSHOT',
  'DESCARTAVEL',
  'SUPER8',
  'SOL',
  'PRETOBRANCO',
  'LIMPO',
];

export interface CarimboCamera {
  ativo: boolean;
  mostrarAbertura: boolean;
  fadeInicioFim: boolean;
  corteSuave: boolean;
  statusTexto: string;
  modoFita: 'SP' | 'LP' | 'EP';
  dataLugarTexto: string;
  /** Imagem numa janela 4:3 com tarjas pretas, como filme caseiro antigo. */
  janela43?: boolean;
  /** Janela da imagem: 4:3 (tarjas dos lados) ou cinema (tarjas em cima e embaixo). */
  janela?: '4:3' | 'cinema';
  /** Banho de cor: imagem tingida de uma cor só (ou mudando a cada cena). */
  banho?: BanhoCor;
  /** Luz estourando / queima de filme em alguns cortes. */
  queima?: boolean;
  /** Visor pequeno no canto, como câmera de verdade. */
  visorDiscreto?: boolean;
  /** "Gravado no Rebobina" nos últimos segundos (ligado se não for false). */
  assinatura?: boolean;
}

export type BanhoCor = 'roxo' | 'magenta' | 'verde' | 'ambar' | 'mudando';

export const BANHOS: { id: BanhoCor; nome: string; cor: [number, number, number] }[] = [
  { id: 'roxo', nome: 'Roxo', cor: [0.58, 0.38, 1.0] },
  { id: 'magenta', nome: 'Magenta', cor: [1.0, 0.36, 0.72] },
  { id: 'verde', nome: 'Verde', cor: [0.38, 0.95, 0.55] },
  { id: 'ambar', nome: 'Âmbar', cor: [1.0, 0.64, 0.26] },
];

export interface FitaProjeto {
  id: string;
  titulo: string;
  criadoEm: string;
  formato: AspectoVideo;
  estilo: EstiloMontagem;
  filtro: FiltroVisual;
  carimbo?: CarimboCamera;
  quantidadeClipes: number;
  nomeMusica: string;
  nomesArquivos?: string[];
  corEtiqueta: string;
  /** Quadro do vídeo gravado (JPEG pequeno em data URL), para a capinha na estante. */
  capa?: string;
  /** Versões do MP4 guardadas no aparelho (armazenamento interno do navegador). */
  gravadas?: ('16:9' | '9:16')[];
}

export const CORES_FITA = [
  '#E6A82E',
  '#D94E34',
  '#1F7A8C',
  '#3A7D44',
  '#8C4A6E',
];

export const ESTILOS_INFO: Record<
  EstiloMontagem,
  { nome: string; tag: string; descricao: string; batidasPorCorte: number }
> = {
  FILME: {
    nome: 'Contemplativo',
    tag: 'Cinema',
    descricao: 'Cenas longas e soltas que respiram com a música, como filme de família.',
    batidasPorCorte: 0,
  },
  PASSEIO: {
    nome: 'Passeio',
    tag: 'Dupla exposição',
    descricao: 'Mistura cenas curtas e longas, com uma imagem se sobrepondo à outra.',
    batidasPorCorte: 0,
  },
  VERAO: {
    nome: 'Verão',
    tag: 'Câmera na mão',
    descricao: 'Rajadas de cenas rápidas, como amigos filmando um dia de praia.',
    batidasPorCorte: 0,
  },
  FLOW: {
    nome: 'No compasso',
    tag: 'Equilibrado',
    descricao: 'Um corte a cada compasso da música. O equilíbrio.',
    batidasPorCorte: 4,
  },
  PULSE: {
    nome: 'Agitado',
    tag: 'Dinâmico',
    descricao: 'Corta junto da batida. Para música animada.',
    batidasPorCorte: 2,
  },
  MEMORY: {
    nome: 'Calmo',
    tag: 'Nostálgico',
    descricao: 'Cenas longas, para saborear cada momento. Bom para música lenta.',
    batidasPorCorte: 8,
  },
};

export const FILTROS_INFO: Record<
  FiltroVisual,
  {
    nome: string;
    tag: string;
    descricao: string;
    /** Usado só como plano B em navegadores sem WebGL2. */
    cssFiltro: string;
  }
> = {
  VHS_94: {
    nome: 'Fita Magnética',
    tag: 'VHS',
    descricao: 'Cor que escorre, pretos lavados e o chiado da fita. SP/LP/EP muda o desgaste.',
    cssFiltro: 'contrast(0.92) saturate(0.95) sepia(0.15) brightness(1.02)',
  },
  HANDYCAM: {
    nome: 'Filmadora Hi8',
    tag: 'Camcorder',
    descricao: 'Contorno marcado de filmadora, tom quente de domingo à tarde.',
    cssFiltro: 'contrast(1.1) saturate(1.08) sepia(0.1)',
  },
  CYBERSHOT: {
    nome: 'Câmera Digital',
    tag: '2004',
    descricao: 'Céu estourado, cores de CCD e franja roxa nos contornos claros.',
    cssFiltro: 'contrast(1.18) saturate(1.25) brightness(1.06)',
  },
  DESCARTAVEL: {
    nome: 'Descartável',
    tag: '35mm',
    descricao: 'Película de farmácia: grão, brilho alaranjado e amarelo dourado.',
    cssFiltro: 'contrast(1.06) saturate(1.1) sepia(0.2)',
  },
  SUPER8: {
    nome: 'Super 8',
    tag: 'Película',
    descricao: 'Quadro que balança, luz vazando e cantos de projetor.',
    cssFiltro: 'contrast(1.12) saturate(0.9) sepia(0.28)',
  },
  SOL: {
    nome: 'Verão',
    tag: 'Sol',
    descricao: 'Cores quentes e desbotadas, sol estourando na lente, imagem macia.',
    cssFiltro: 'contrast(0.95) saturate(0.95) sepia(0.25) brightness(1.06)',
  },
  PRETOBRANCO: {
    nome: 'Preto e branco',
    tag: 'P&B',
    descricao: 'Preto e branco de cinema, contrastado e granulado.',
    cssFiltro: 'grayscale(1) contrast(1.25)',
  },
  LIMPO: {
    nome: 'Original Limpo',
    tag: 'Sem filtro',
    descricao: 'Mantém as cores originais, só com um acerto sutil.',
    cssFiltro: 'none',
  },
};
