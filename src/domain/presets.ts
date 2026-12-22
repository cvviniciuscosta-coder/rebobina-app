import { type FiltroVisual } from './fita';

/**
 * Presets autorais do Rebobina Visual Engine.
 * Cada preset descreve uma "época" em parâmetros independentes,
 * lidos pelo shader em src/media/motorCor.ts.
 */
export interface PresetVisual {
  id: FiltroVisual;
  /** Se true, o modo SP/LP/EP do carimbo aumenta o desgaste da fita. */
  usaFita: boolean;
  /** Resolução interna relativa à saída [x, y]. Menor = mais macio e mais autêntico. */
  resolucao: [number, number];
  cor: {
    exposicao: number; // em stops
    temperatura: number; // -1 frio … +1 quente
    matiz: number; // -1 verde … +1 magenta
    contraste: number; // 1 = neutro
    saturacao: number; // 1 = neutro
    pretos: number; // levanta o preto (0 = preto puro)
    brancos: number; // teto dos brancos (1 = branco puro)
    rolloff: number; // 0..1 compressão suave das altas luzes (película)
    estouro: number; // 0..1 estouro duro das altas luzes (CCD digital)
    sombras: [number, number, number]; // tom adicionado nas sombras
    luzes: [number, number, number]; // tom adicionado nas altas luzes
  };
  textura: {
    grao: number;
    tamanhoGrao: number; // em pixels de saída
    halation: number;
    halationCor: [number, number, number];
    halationLimiar: number; // luminância onde o brilho começa
    halationRaio: number;
    vinheta: number;
    aberracao: number; // separação RGB nas bordas
    nitidez: number; // >0 realce de borda (halo de filmadora), <0 amaciamento
  };
  analogico: {
    scanlines: number;
    chromaBleed: number;
    tracking: number;
    ruido: number;
    headSwitch: number;
    flicker: number;
    weave: number; // balanço do quadro (película)
    vazamentoLuz: number;
    cantos: number; // cantos arredondados de projetor
  };
}

const ZERO_ANALOGICO: PresetVisual['analogico'] = {
  scanlines: 0,
  chromaBleed: 0,
  tracking: 0,
  ruido: 0,
  headSwitch: 0,
  flicker: 0,
  weave: 0,
  vazamentoLuz: 0,
  cantos: 0,
};

export const PRESETS: Record<FiltroVisual, PresetVisual> = {
  VHS_94: {
    id: 'VHS_94',
    usaFita: true,
    resolucao: [0.5, 0.82],
    cor: {
      exposicao: 0.05,
      temperatura: 0.07,
      matiz: 0.02,
      contraste: 0.9,
      saturacao: 0.92,
      pretos: 0.06,
      brancos: 0.95,
      rolloff: 0.6,
      estouro: 0,
      sombras: [-0.01, 0.012, 0.035],
      luzes: [0.035, 0.018, -0.02],
    },
    textura: {
      grao: 0.035,
      tamanhoGrao: 1.4,
      halation: 0.16,
      halationCor: [1.0, 0.5, 0.3],
      halationLimiar: 0.72,
      halationRaio: 1.0,
      vinheta: 0.28,
      aberracao: 0.7,
      nitidez: 0.35,
    },
    analogico: {
      ...ZERO_ANALOGICO,
      scanlines: 0.1,
      chromaBleed: 1.0,
      tracking: 0.35,
      ruido: 0.3,
      headSwitch: 1.0,
      flicker: 0.015,
    },
  },

  HANDYCAM: {
    id: 'HANDYCAM',
    usaFita: true,
    resolucao: [0.6, 0.88],
    cor: {
      exposicao: 0.08,
      temperatura: 0.12,
      matiz: 0.0,
      contraste: 1.06,
      saturacao: 1.06,
      pretos: 0.03,
      brancos: 0.97,
      rolloff: 0.55,
      estouro: 0,
      sombras: [0.0, 0.01, 0.02],
      luzes: [0.05, 0.03, -0.02],
    },
    textura: {
      grao: 0.03,
      tamanhoGrao: 1.3,
      halation: 0.12,
      halationCor: [1.0, 0.65, 0.4],
      halationLimiar: 0.78,
      halationRaio: 0.8,
      vinheta: 0.32,
      aberracao: 0.9,
      nitidez: 0.95,
    },
    analogico: {
      ...ZERO_ANALOGICO,
      scanlines: 0.07,
      chromaBleed: 0.55,
      tracking: 0.12,
      ruido: 0.12,
      headSwitch: 0.5,
      flicker: 0.01,
    },
  },

  CYBERSHOT: {
    id: 'CYBERSHOT',
    usaFita: false,
    resolucao: [0.72, 0.72],
    cor: {
      exposicao: 0.22,
      temperatura: -0.05,
      matiz: -0.02,
      contraste: 1.2,
      saturacao: 1.22,
      pretos: 0.0,
      brancos: 1.0,
      rolloff: 0,
      estouro: 0.85,
      sombras: [-0.01, 0.0, 0.04],
      luzes: [0.0, 0.015, 0.025],
    },
    textura: {
      grao: 0.022,
      tamanhoGrao: 1.0,
      halation: 0.35,
      halationCor: [0.75, 0.35, 1.0], // franja roxa do CCD
      halationLimiar: 0.86,
      halationRaio: 0.45,
      vinheta: 0.14,
      aberracao: 1.1,
      nitidez: 0.6,
    },
    analogico: { ...ZERO_ANALOGICO },
  },

  DESCARTAVEL: {
    id: 'DESCARTAVEL',
    usaFita: false,
    resolucao: [1, 1],
    cor: {
      exposicao: 0.1,
      temperatura: 0.15,
      matiz: 0.03,
      contraste: 1.08,
      saturacao: 1.1,
      pretos: 0.045,
      brancos: 0.98,
      rolloff: 0.85,
      estouro: 0,
      sombras: [0.015, 0.0, 0.03],
      luzes: [0.06, 0.04, -0.03],
    },
    textura: {
      grao: 0.06,
      tamanhoGrao: 1.4,
      halation: 0.38,
      halationCor: [1.0, 0.38, 0.18],
      halationLimiar: 0.68,
      halationRaio: 1.6,
      vinheta: 0.45,
      aberracao: 0.4,
      nitidez: -0.15,
    },
    analogico: { ...ZERO_ANALOGICO },
  },

  SUPER8: {
    id: 'SUPER8',
    usaFita: false,
    resolucao: [0.68, 0.68],
    cor: {
      exposicao: 0.05,
      temperatura: 0.13,
      matiz: 0.02,
      contraste: 1.12,
      saturacao: 0.94,
      pretos: 0.05,
      brancos: 0.96,
      rolloff: 0.75,
      estouro: 0,
      sombras: [0.02, 0.01, 0.0],
      luzes: [0.05, 0.03, -0.035],
    },
    textura: {
      grao: 0.085,
      tamanhoGrao: 1.7,
      halation: 0.3,
      halationCor: [1.0, 0.42, 0.2],
      halationLimiar: 0.7,
      halationRaio: 1.4,
      vinheta: 0.6,
      aberracao: 0.3,
      nitidez: -0.3,
    },
    analogico: {
      ...ZERO_ANALOGICO,
      flicker: 0.06,
      weave: 1.0,
      vazamentoLuz: 0.55,
      cantos: 1.0,
    },
  },

  SOL: {
    id: 'SOL',
    usaFita: false,
    resolucao: [0.75, 0.75],
    cor: {
      exposicao: 0.12,
      temperatura: 0.18,
      matiz: 0.03,
      contraste: 0.96,
      saturacao: 0.95,
      pretos: 0.07,
      brancos: 0.96,
      rolloff: 0.9,
      estouro: 0,
      sombras: [0.02, 0.01, 0.04],
      luzes: [0.06, 0.04, -0.02],
    },
    textura: {
      grao: 0.05,
      tamanhoGrao: 1.5,
      halation: 0.5,
      halationCor: [1.0, 0.55, 0.25],
      halationLimiar: 0.6,
      halationRaio: 1.8,
      vinheta: 0.35,
      aberracao: 0.5,
      nitidez: -0.25,
    },
    analogico: { ...ZERO_ANALOGICO, weave: 0.5, flicker: 0.02, vazamentoLuz: 0.25 },
  },

  PRETOBRANCO: {
    id: 'PRETOBRANCO',
    usaFita: false,
    resolucao: [0.85, 0.85],
    cor: {
      exposicao: 0.02,
      temperatura: 0,
      matiz: 0,
      contraste: 1.28,
      saturacao: 0,
      pretos: 0.025,
      brancos: 0.98,
      rolloff: 0.5,
      estouro: 0,
      sombras: [0, 0, 0],
      luzes: [0, 0, 0],
    },
    textura: {
      grao: 0.06,
      tamanhoGrao: 1.3,
      halation: 0.12,
      halationCor: [1, 1, 1],
      halationLimiar: 0.8,
      halationRaio: 1.2,
      vinheta: 0.5,
      aberracao: 0,
      nitidez: 0.15,
    },
    analogico: { ...ZERO_ANALOGICO, flicker: 0.015 },
  },

  LIMPO: {
    id: 'LIMPO',
    usaFita: false,
    resolucao: [1, 1],
    cor: {
      exposicao: 0,
      temperatura: 0,
      matiz: 0,
      contraste: 1.03,
      saturacao: 1.04,
      pretos: 0,
      brancos: 1,
      rolloff: 0.2,
      estouro: 0,
      sombras: [0, 0, 0],
      luzes: [0, 0, 0],
    },
    textura: {
      grao: 0,
      tamanhoGrao: 1,
      halation: 0,
      halationCor: [1, 1, 1],
      halationLimiar: 1,
      halationRaio: 1,
      vinheta: 0,
      aberracao: 0,
      nitidez: 0,
    },
    analogico: { ...ZERO_ANALOGICO },
  },
};

/** SP/LP/EP: quanto mais longo o modo, mais a fita "gasta". */
export function fatorDesgaste(preset: PresetVisual, modoFita?: 'SP' | 'LP' | 'EP'): number {
  if (!preset.usaFita) return 1;
  if (modoFita === 'EP') return 2.3;
  if (modoFita === 'LP') return 1.55;
  return 1;
}
