import { type CarimboCamera } from '../domain/fita';
import { type SegmentoCorte } from '../domain/planejador';
import { calcularTransicao, indiceSegmentoEm } from '../domain/acabamento';

/**
 * Deck duplo da prévia: dois <video> que se revezam.
 * Enquanto um toca o trecho atual, o outro já está carregado e parado
 * no início do próximo trecho. No corte, a troca é instantânea, sem tela preta.
 * Na transição suave, a cena que sai continua tocando por alguns quadros
 * para ser misturada com a que entra.
 */
export interface EstadoDeck {
  atual: HTMLVideoElement | null;
  anterior: HTMLVideoElement | null;
  pesoAnterior: number;
}

interface Slot {
  video: HTMLVideoElement;
  segmento: number;
  url: string;
  busca: number | null; // seek pendente até ter metadados
}

const TOLERANCIA_SYNC = 0.25;

export class DeckDuplo {
  private slots: [Slot, Slot];
  private urls: string[];
  private segmentos: SegmentoCorte[];
  private carimbo?: CarimboCamera;

  constructor(
    videos: [HTMLVideoElement, HTMLVideoElement],
    urls: string[],
    segmentos: SegmentoCorte[],
    carimbo?: CarimboCamera
  ) {
    this.urls = urls;
    this.segmentos = segmentos;
    this.carimbo = carimbo;
    this.slots = videos.map((video) => {
      const slot: Slot = { video, segmento: -1, url: '', busca: null };
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.addEventListener('loadedmetadata', () => {
        if (slot.busca !== null) {
          video.currentTime = this.limitar(video, slot.busca);
          slot.busca = null;
        }
      });
      return slot;
    }) as [Slot, Slot];
  }

  /** Chamar a cada quadro de tela. */
  atualizar(t: number, tocando: boolean): EstadoDeck {
    const segs = this.segmentos;
    if (segs.length === 0) return { atual: null, anterior: null, pesoAnterior: 0 };

    const idx = indiceSegmentoEm(t, segs);
    const tr = calcularTransicao(t, segs, this.carimbo);

    // Slot do trecho atual: reaproveita se já está preparado
    let atual = this.slots.find((s) => s.segmento === idx);
    if (!atual) {
      const ocupadoPelaTransicao = tr
        ? this.slots.find((s) => s.segmento === tr.indiceAnterior)
        : undefined;
      atual = this.slots.find((s) => s !== ocupadoPelaTransicao) ?? this.slots[0];
      this.carregar(atual, idx, t);
    }
    const outro = this.slots[0] === atual ? this.slots[1] : this.slots[0];

    // Mantém o atual sincronizado com a música
    this.sincronizar(atual, idx, t, tocando);

    // Durante a transição, a cena que sai continua tocando por baixo
    let anterior: HTMLVideoElement | null = null;
    let pesoAnterior = 0;
    if (tr && outro.segmento === tr.indiceAnterior && outro.video.readyState >= 2) {
      this.sincronizar(outro, tr.indiceAnterior, t, tocando);
      anterior = outro.video;
      pesoAnterior = tr.pesoAnterior;
    } else if (idx + 1 < segs.length && outro.segmento !== idx + 1) {
      // Fora da transição: deixa o próximo trecho pronto e parado
      outro.video.pause();
      this.carregar(outro, idx + 1, segs[idx + 1].inicioNaMusica);
    } else if (!tr) {
      outro.video.pause();
    }

    // Se o atual ainda não tem imagem, segura a cena anterior em vez de mostrar preto
    if (atual.video.readyState < 2) {
      const reserva = outro.video.readyState >= 2 ? outro.video : null;
      return { atual: reserva, anterior: null, pesoAnterior: 0 };
    }
    return { atual: atual.video, anterior, pesoAnterior };
  }

  /** Troca o plano de cortes (ritmo, música ou trecho novos) mantendo os vídeos já carregados. */
  definirSegmentos(segmentos: SegmentoCorte[]) {
    this.segmentos = segmentos;
    this.slots.forEach((s) => {
      s.segmento = -1;
    });
  }

  pausar() {
    this.slots.forEach((s) => s.video.pause());
  }

  /** Esquece o estado (após Stop, rebobinar, avançar ou clicar na barra). */
  reiniciar() {
    this.slots.forEach((s) => {
      s.video.pause();
      s.segmento = -1;
    });
  }

  private tempoNoClipe(idx: number, t: number): number {
    const seg = this.segmentos[idx];
    return seg.inicioNoVideo + Math.max(0, t - seg.inicioNaMusica);
  }

  private carregar(slot: Slot, idx: number, t: number) {
    const seg = this.segmentos[idx];
    const url = this.urls[seg.clipeIndice] ?? this.urls[0];
    slot.segmento = idx;
    const alvo = this.tempoNoClipe(idx, t);
    if (slot.url !== url) {
      slot.url = url;
      slot.busca = alvo;
      slot.video.src = url;
      slot.video.load();
    } else if (slot.video.readyState >= 1) {
      slot.video.currentTime = this.limitar(slot.video, alvo);
    } else {
      slot.busca = alvo;
    }
  }

  private sincronizar(slot: Slot, idx: number, t: number, tocando: boolean) {
    const v = slot.video;
    if (v.readyState >= 1 && slot.busca === null) {
      const alvo = this.limitar(v, this.tempoNoClipe(idx, t));
      const tolerancia = tocando ? TOLERANCIA_SYNC : 0.04;
      if (Math.abs(v.currentTime - alvo) > tolerancia && !v.seeking) {
        v.currentTime = alvo;
      }
    }
    if (tocando) {
      if (v.paused && v.readyState >= 2) v.play().catch(() => {});
    } else if (!v.paused) {
      v.pause();
    }
  }

  private limitar(v: HTMLVideoElement, alvo: number): number {
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : alvo + 1;
    return Math.max(0, Math.min(dur - 0.05, alvo));
  }
}
