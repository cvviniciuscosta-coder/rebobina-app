import type { BanhoCor, EstiloMontagem, FiltroVisual } from './fita';

/** Receitas de um toque: o clima das referências que inspiram o Rebobina. */
export const RECEITAS: {
  id: string;
  nome: string;
  desc: string;
  fundo: string;
  sub: string;
  filtro: FiltroVisual;
  estilo: EstiloMontagem;
  janela?: '4:3' | 'cinema';
  banho?: BanhoCor;
  queima: boolean;
  visor: boolean;
  visorDiscreto: boolean;
}[] = [
  { id: 'mormaco', sub: 'super 8, cores mudando', nome: 'Mormaço', desc: 'Super 8, cenas longas, janela 4:3, cores mudando e luz estourando', fundo: 'linear-gradient(135deg,#e7a15a,#c2577d 55%,#5c8f6a)', filtro: 'SUPER8', estilo: 'FILME', janela: '4:3', banho: 'mudando', queima: true, visor: false, visorDiscreto: false },
  { id: 'palco', sub: 'VHS roxa de show', nome: 'Palco roxo', desc: 'Fita VHS banhada de roxo e cenas que se sobrepõem', fundo: 'linear-gradient(135deg,#1d1238,#6b46d6 60%,#b48cff)', filtro: 'VHS_94', estilo: 'FILME', banho: 'roxo', queima: false, visor: true, visorDiscreto: true },
  { id: 'verao', sub: 'sol, câmera na mão', nome: 'Verão', desc: 'Sol na lente, câmera na mão e cenas rápidas em 4:3', fundo: 'linear-gradient(135deg,#f6c56b,#f08a4b 55%,#4fa3b8)', filtro: 'SOL', estilo: 'VERAO', janela: '4:3', queima: true, visor: false, visorDiscreto: false },
  { id: 'cinema', sub: 'preto e branco, cinema', nome: 'Cinema P&B', desc: 'Preto e branco, tarjas de cinema e imagens sobrepostas', fundo: 'linear-gradient(135deg,#0d0d0d,#6b6b6b 60%,#e8e8e8)', filtro: 'PRETOBRANCO', estilo: 'PASSEIO', janela: 'cinema', queima: false, visor: false, visorDiscreto: false },
];

/** Nome curto e época de cada aparência, como aparecem nas fichas do Estúdio. */
export const ERAS_ESTILO: Record<FiltroVisual, { curto: string; era: string }> = {
  VHS_94: { curto: 'Fita VHS', era: 'domingo, 1996' },
  HANDYCAM: { curto: 'Hi8', era: 'filmadora de mão' },
  CYBERSHOT: { curto: 'Digital', era: 'Cyber-shot, 2004' },
  DESCARTAVEL: { curto: 'Descartável', era: 'filme de farmácia' },
  SUPER8: { curto: 'Super 8', era: 'projetor da sala' },
  SOL: { curto: 'Verão', era: 'sol na lente' },
  PRETOBRANCO: { curto: 'P&B', era: 'cinema de arte' },
  LIMPO: { curto: 'Original', era: 'sem efeito' },
};
