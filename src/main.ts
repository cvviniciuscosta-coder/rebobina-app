// Fontes embutidas no app (funcionam offline, sem depender de servidores externos)
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/vt323/latin-400.css';
import './styles/main.css';
import { ICONES, ICONES_EST } from './ui/icones';
import { CURIOSIDADES_EPOCA } from './domain/curiosidades';
import { ERAS_ESTILO, RECEITAS } from './domain/receitas';
import { descreverAparelho, ehCelular, ehIOS, ehSafari } from './ui/plataforma';
import { capaDoVideo } from './media/capa';
import {
  type AspectoVideo,
  type CarimboCamera,
  CORES_FITA,
  ESTILOS_INFO,
  type EstiloMontagem,
  BANHOS,
  type BanhoCor,
  FILTROS_INFO,
  type FiltroVisual,
  type FitaProjeto,
  ORDEM_FILTROS,
  ORDEM_RITMOS,
} from './domain/fita';
import { PRESETS, fatorDesgaste } from './domain/presets';
import { calcularFade, efeitosDoQuadro } from './domain/acabamento';
import { MotorCor, suportaWebGL2 } from './media/motorCor';
import { type DuracaoAlvo, analiseDoTrecho, escolherTrecho } from './domain/trecho';
import { DeckDuplo } from './media/deckDuplo';
import { apagarMp4s, guardarMp4, lerMp4, type VersaoFita } from './media/arquivoFitas';
import { analisarTakes } from './media/analiseTakes';
import { dataMaisAntiga, formatarDataFita, nomeDaMusicaPelasTags } from './media/metadados';
import {
  type ClipeEntrada,
  gerarPlanoDeCortes,
  type SegmentoCorte,
} from './domain/planejador';
import { analisarMusica, type RitmoMusical } from './audio/analisador';
import {
  gerarArquivoMixtape,
  MIXTAPE_FAIXAS,
} from './audio/mixtape';
import { radioVhs97 } from './audio/radioVhs';
import { desenharCarimbo, renderizarVideoclipe } from './media/motorVideo';
import { converterParaH264, gravarComWebCodecs, webCodecsDisponivel, type FormatoSaida } from './media/gravadorWebCodecs';

/** 'inicio' é a apresentação do app (aberta pelo logo quando já existem fitas). */
type TelaAtiva = 'inicio' | 'estante' | 'nova-fita' | 'previa';
type ModoAudio = 'arquivo' | 'mixtape';

const STORAGE_KEY = 'rebobina_fitas_v1';
/** Quantos vídeos cabem numa fita. A prévia usa só 2 players por vez; o limite protege a memória do celular. */
const LIMITE_VIDEOS = 30;


function carregarEstante(): FitaProjeto[] {
  try {
    const salvo = localStorage.getItem(STORAGE_KEY);
    return salvo ? (JSON.parse(salvo) as FitaProjeto[]) : [];
  } catch {
    return [];
  }
}

function salvarEstante(lista: FitaProjeto[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
  } catch {
    // ignora
  }
}

function dataLugarRetroPadrao(): string {
  const agora = new Date();
  const dia = String(agora.getDate()).padStart(2, '0');
  const mes = agora
    .toLocaleDateString('pt-BR', { month: 'short' })
    .replace('.', '')
    .toUpperCase();
  return `${dia} ${mes} 1997 • BRASIL`;
}


function criarRascunhoLimpo() {
  return {
    titulo: '',
    /** Fita de demonstração com os vídeos de exemplo (usa um trecho curto da trilha). */
    exemplo: false,
    formato: '16:9' as AspectoVideo,
    estilo: 'FILME' as EstiloMontagem,
    filtro: 'VHS_94' as FiltroVisual,
    carimbo: {
      ativo: true,
      mostrarAbertura: true,
      fadeInicioFim: true,
      corteSuave: true,
      assinatura: true,
      statusTexto: 'PLAY',
      modoFita: 'SP' as 'SP' | 'LP' | 'EP',
      dataLugarTexto: dataLugarRetroPadrao(),
    } as CarimboCamera,
    modoAudio: 'arquivo' as ModoAudio,
    mixtapeId: MIXTAPE_FAIXAS[0].id,
    videos: [] as File[],
    musica: null as File | null,
  };
}

let tela: TelaAtiva = 'estante';
let processando = false;
/** Montando a fita (analisando música e vídeos) até o estúdio abrir. */
let montando = false;
let estante: FitaProjeto[] = carregarEstante();
let fichaAbertaId: string | null = null;
let editandoMusicaId: string | null = null;
let volumeAtual = 0.9;
let mudoAtivo = false;
let indiceCuriosidade = 0;
let timerCuriosidade: number | null = null;
let thumbVideoDataUrl: string | null = null;

// --- Rebobina Visual Engine: prévia ao vivo e miniaturas pelo mesmo shader da exportação
let motorPrevia: MotorCor | null = null;
let loopTelaId: number | null = null;
let motorMiniaturas: MotorCor | null | undefined;
let miniaturasEstilo: Partial<Record<FiltroVisual, string>> = {};
let miniaturasReceita: Record<string, string> = {};
let chaveMiniaturas = '';

function desenharCenaAmostra(): HTMLCanvasElement {
  // Cena de pôr do sol desenhada à mão, usada antes de o usuário escolher vídeos.
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const g = c.getContext('2d')!;
  const ceu = g.createLinearGradient(0, 0, 0, 230);
  ceu.addColorStop(0, '#1d3b6e');
  ceu.addColorStop(0.55, '#e0785a');
  ceu.addColorStop(1, '#ffd08a');
  g.fillStyle = ceu;
  g.fillRect(0, 0, 640, 230);
  const sol = g.createRadialGradient(400, 205, 4, 400, 205, 70);
  sol.addColorStop(0, '#fffbe8');
  sol.addColorStop(0.35, '#ffe9a8');
  sol.addColorStop(1, 'rgba(255, 200, 120, 0)');
  g.fillStyle = sol;
  g.fillRect(300, 120, 200, 120);
  const mar = g.createLinearGradient(0, 230, 0, 360);
  mar.addColorStop(0, '#2f5f73');
  mar.addColorStop(1, '#0f2430');
  g.fillStyle = mar;
  g.fillRect(0, 230, 640, 130);
  g.fillStyle = 'rgba(255, 230, 170, 0.55)';
  for (let i = 0; i < 14; i++) {
    const y = 236 + i * 7;
    const w = 90 - i * 5;
    g.fillRect(400 - w / 2 + Math.sin(i) * 10, y, w, 2);
  }
  // Areia e coqueiro em silhueta
  g.fillStyle = '#120d0b';
  g.beginPath();
  g.moveTo(0, 300);
  g.quadraticCurveTo(200, 285, 330, 330);
  g.lineTo(330, 360);
  g.lineTo(0, 360);
  g.fill();
  g.strokeStyle = '#120d0b';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(120, 300);
  g.quadraticCurveTo(105, 180, 150, 90);
  g.stroke();
  g.lineWidth = 6;
  for (const [dx, dy] of [[-80, 20], [-60, -25], [10, -40], [70, -10], [85, 35], [-30, 50]]) {
    g.beginPath();
    g.moveTo(150, 90);
    g.quadraticCurveTo(150 + dx * 0.5, 90 + dy - 25, 150 + dx, 90 + dy + 25);
    g.stroke();
  }
  // Duas pessoas na beira
  g.fillStyle = '#120d0b';
  for (const x of [250, 272]) {
    g.beginPath();
    g.arc(x, 268, 6, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x - 5, 274, 10, 26);
  }
  return c;
}

function carregarImagem(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

let aoGerarMiniaturas: (() => void) | null = null;

async function gerarMiniaturasEstilos() {
  const modo = previaAtual?.fita.carimbo?.modoFita ?? rascunho.carimbo.modoFita;
  const chave = `${thumbVideoDataUrl?.length ?? 0}:${thumbVideoDataUrl?.slice(-48) ?? 'amostra'}:${modo}`;
  if (chave === chaveMiniaturas) return;
  chaveMiniaturas = chave;

  if (motorMiniaturas === undefined) motorMiniaturas = MotorCor.criar(480, 270);
  const motor = motorMiniaturas;
  if (!motor) return;

  const fonte: HTMLImageElement | HTMLCanvasElement | null = thumbVideoDataUrl
    ? await carregarImagem(thumbVideoDataUrl)
    : desenharCenaAmostra();
  if (!fonte || chave !== chaveMiniaturas) return;

  const novas: Partial<Record<FiltroVisual, string>> = {};
  for (const id of ORDEM_FILTROS) {
    const preset = PRESETS[id];
    motor.desenhar(fonte, preset, {
      tempo: 2.6,
      desgaste: fatorDesgaste(preset, modo),
    });
    novas[id] = motor.canvas.toDataURL('image/jpeg', 0.86);
  }
  const novasReceitas: Record<string, string> = {};
  for (const r of RECEITAS) {
    const preset = PRESETS[r.filtro];
    const banhoId = r.banho === 'mudando' ? 'magenta' : r.banho;
    const banho = banhoId ? BANHOS.find((b) => b.id === banhoId)?.cor ?? null : null;
    motor.desenhar(fonte, preset, {
      tempo: 2.6,
      desgaste: fatorDesgaste(preset, modo),
      banho,
      queima: r.queima ? 0.35 : 0,
      sementeQueima: 3,
      janelaAspecto: r.janela === '4:3' ? 4 / 3 : r.janela === 'cinema' ? 2.39 : undefined,
    });
    novasReceitas[r.id] = motor.canvas.toDataURL('image/jpeg', 0.86);
  }
  if (chave !== chaveMiniaturas) return;
  miniaturasEstilo = novas;
  miniaturasReceita = novasReceitas;

  if (tela === 'previa') aoGerarMiniaturas?.();
}

function pararLoopTela() {
  if (loopTelaId !== null) {
    cancelAnimationFrame(loopTelaId);
    loopTelaId = null;
  }
  motorPrevia?.destruir();
  motorPrevia = null;
}

let rascunho = criarRascunhoLimpo();

let previaAtual: {
  fita: FitaProjeto;
  salvaNaEstante: boolean;
  arquivosVideo: File[];
  arquivoMusica: File;
  clipesMetadata: ClipeEntrada[];
  picosSegundos: number[];
  ritmo: RitmoMusical | null;
  duracaoMusica: number;
  videoUrls: string[];
  musicaUrl: string;
  segmentos: SegmentoCorte[];
  mp4TvUrl: string | null;
  mp4CelularUrl: string | null;
  progressoPct: number;
  statusRender: string;
  /** Estúdio */
  inicioMusica: number;
  duracaoAlvo: DuracaoAlvo;
  duracaoMusicaInteira: number;
  painel: PainelEstudio;
  analisandoMusica: boolean;
  receita?: string;
} | null = null;


type PainelEstudio = 'estilo' | 'ritmo' | 'trilha' | 'abertura';
let deckEstudio: DeckDuplo | null = null;
let estudioSujo = true;


/** Refaz o trecho da música e o plano de cortes a partir da análise guardada. */
function recalcularPlano() {
  const p = previaAtual;
  if (!p) return;
  const trecho = escolherTrecho(p.duracaoAlvo, p.duracaoMusicaInteira, p.picosSegundos, p.ritmo);
  const an = analiseDoTrecho(trecho, p.picosSegundos, p.ritmo);
  p.inicioMusica = trecho.inicio;
  p.duracaoMusica = trecho.duracao;
  p.segmentos = gerarPlanoDeCortes({
    clipes: p.clipesMetadata,
    picosSegundos: an.picos,
    ritmo: an.ritmo,
    duracaoMusica: trecho.duracao,
    estilo: p.fita.estilo,
  });
  if (p.mp4TvUrl) URL.revokeObjectURL(p.mp4TvUrl);
  if (p.mp4CelularUrl) URL.revokeObjectURL(p.mp4CelularUrl);
  p.mp4TvUrl = null;
  p.mp4CelularUrl = null;
  deckEstudio?.definirSegmentos(p.segmentos);
  estudioSujo = true;
}

/** Duração média das cenas que cada ritmo daria com a música atual. */
function mediaCenasPorEstilo(estilo: EstiloMontagem): number {
  const p = previaAtual;
  if (!p) return 0;
  const trecho = { inicio: p.inicioMusica, duracao: p.duracaoMusica };
  const an = analiseDoTrecho(trecho, p.picosSegundos, p.ritmo);
  const segs = gerarPlanoDeCortes({
    clipes: p.clipesMetadata,
    picosSegundos: an.picos,
    ritmo: an.ritmo,
    duracaoMusica: trecho.duracao,
    estilo,
  });
  return segs.length ? trecho.duracao / segs.length : 0;
}

function formatarMinSeg(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = Math.floor(seg % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Abre a fita de demonstração (definida em bindEvents, onde estão as ações da tela). */
let iniciarExemplo: (btn: HTMLButtonElement | null) => Promise<void> = async () => undefined;

/** Contato de quem criou o app (aparece só como ícone, sem mostrar o endereço). */
const EMAIL_CONTATO = 'ofantasticomundodemavi@gmail.com';

function linkContato(assunto: string, corpo = ''): string {
  const q = `subject=${encodeURIComponent(assunto)}${corpo ? `&body=${encodeURIComponent(corpo)}` : ''}`;
  return `mailto:${EMAIL_CONTATO}?${q}`;
}

/** Recados da última montagem (ex.: vídeo que este aparelho não conseguiu abrir). */
let avisosDaMontagem: string[] = [];

/** Erro já escrito para quem usa o app (sem jargão). */
class ErroAmigavel extends Error {
  titulo: string;
  constructor(titulo: string, texto: string) {
    super(texto);
    this.titulo = titulo;
  }
}

function renderOsdEstudio(): string {
  // O visor é desenhado no canvas com a mesma letra de videocassete do vídeo gravado
  return '<canvas id="osd-canvas" class="est-osd-canvas" aria-hidden="true"></canvas>';
}

function renderMetaEstudio(): string {
  const p = previaAtual!;
  const bpm = p.ritmo && p.ritmo.confianca >= 0.2 ? ` · ${Math.round(p.ritmo.bpm)} BPM` : '';
  const material = p.clipesMetadata.reduce((acc, c) => acc + (c.duracao || 0), 0);
  const aviso =
    material > 0 && material < p.duracaoMusica * 0.95
      ? `<div class="est-aviso">Você tem ${formatarMinSeg(material)} de vídeo para ${formatarMinSeg(p.duracaoMusica)} de música, então algumas cenas vão se repetir. Dá para pôr mais vídeos ou escolher um trecho menor na aba Trilha.</div>`
      : '';
  const extras = avisosDaMontagem.map((a) => `<div class="est-aviso">${escapeHtml(a)}</div>`).join('');
  return `${p.segmentos.length} CENAS · ${formatarMinSeg(p.duracaoMusica)}${bpm}${aviso}${extras}`;
}

function renderPainelEstudio(): string {
  const p = previaAtual!;
  if (p.painel === 'abertura') p.painel = 'estilo';
  const proximo: Record<string, string> = {
    estilo: `<button type="button" class="est-proximo" data-ir-aba="ritmo">Próximo: Ritmo <span aria-hidden="true">→</span></button>`,
    ritmo: `<button type="button" class="est-proximo" data-ir-aba="trilha">Próximo: Trilha <span aria-hidden="true">→</span></button>`,
    trilha: `<button type="button" class="est-proximo is-final" data-ir-gravar>Tudo pronto? Gravar a fita <span aria-hidden="true">→</span></button>`,
  };
  return renderPainelConteudo() + (proximo[p.painel] ?? '');
}

function renderPainelConteudo(): string {
  const p = previaAtual!;
  const c = p.fita.carimbo!;
  if (p.painel === 'estilo') {
    return `
      <div class="est-painel-cab"><h2>Visual da fita</h2></div>
      <div class="est-fichas">
        ${RECEITAS.map((r) => {
          const img = miniaturasReceita[r.id] ?? thumbVideoDataUrl;
          const sel = p.receita === r.id;
          return `
          <button type="button" class="est-ficha ${sel ? 'is-sel' : ''}" data-est-receita="${r.id}" aria-pressed="${sel}" title="${escapeHtml(r.desc)}">
            <span class="est-ficha-img">${img ? `<img data-thumb-receita="${r.id}" src="${img}" alt="" />` : ''}<em class="est-ficha-selo">completa</em></span>
            <strong>${r.nome}</strong>
            <span>${r.sub}</span>
          </button>`;
        }).join('')}
        ${ORDEM_FILTROS.map((id) => {
          const img = miniaturasEstilo[id] ?? thumbVideoDataUrl;
          const sel = !p.receita && p.fita.filtro === id;
          return `
          <button type="button" class="est-ficha ${sel ? 'is-sel' : ''}" data-est-filtro="${id}" aria-pressed="${sel}">
            <span class="est-ficha-img">${img ? `<img data-thumb-filtro="${id}" src="${img}" alt="" />` : ''}</span>
            <strong>${ERAS_ESTILO[id].curto}</strong>
            <span>${ERAS_ESTILO[id].era}</span>
          </button>`;
        }).join('')}
      </div>
      <p class="est-nota">As marcadas como <em>completa</em> também ajustam a cor, a janela e o ritmo.</p>
      <div class="est-cartao est-linha">
        <div>
          <strong>Cor da luz</strong>
          <span>${c.banho ? ({ roxo: 'Roxo', magenta: 'Magenta', verde: 'Verde', ambar: 'Âmbar', mudando: 'Muda a cada cena' } as Record<string, string>)[c.banho] ?? '' : 'Natural'}</span>
        </div>
        <div class="est-banhos" role="radiogroup" aria-label="Cor da luz">
          ${(
            [
              [null, 'Natural', 'transparent'],
              ...BANHOS.map((b) => [b.id, b.nome, `rgb(${b.cor.map((x) => Math.round(x * 255)).join(',')})`]),
              ['mudando', 'Muda a cada cena', 'conic-gradient(#9461ff, #ff5cb8, #61f28c, #ffa342, #9461ff)'],
            ] as [BanhoCor | null, string, string][]
          )
            .map(
              ([id, nome, cor]) =>
                `<button type="button" role="radio" aria-checked="${(c.banho ?? null) === id}" aria-label="${nome}" title="${nome}" class="est-banho ${(c.banho ?? null) === id ? 'is-sel' : ''}" data-est-banho="${id ?? ''}"><span class="est-banho-cor ${id ? '' : 'is-nenhum'}" style="background: ${cor}"></span></button>`
            )
            .join('')}
        </div>
      </div>
      <div class="est-cartao est-linha">
        <div>
          <strong>Luz estourando nos cortes</strong>
          <span>De vez em quando, a luz queima a imagem na troca de cena, como filme velho</span>
        </div>
        <button type="button" role="switch" aria-checked="${Boolean(c.queima)}" aria-label="Luz estourando nos cortes" class="est-switch ${c.queima ? 'is-on' : ''}" data-est-chave="queima"><span></span></button>
      </div>
      <div class="est-cartao est-linha">
        <div>
          <strong>Misturar as cenas</strong>
          <span>Uma cena se dissolve na outra a cada corte, em vez de trocar de uma vez</span>
        </div>
        <button type="button" role="switch" aria-checked="${Boolean(c.corteSuave)}" aria-label="Misturar as cenas" class="est-switch ${c.corteSuave ? 'is-on' : ''}" data-est-chave="corteSuave"><span></span></button>
      </div>
      <div class="est-cartao">
        <strong>Janela da imagem</strong>
        <div class="est-seg est-seg-3" role="radiogroup" aria-label="Janela da imagem">
          ${(
            [
              ['', 'Tela cheia'],
              ['4:3', '4:3 caseiro'],
              ['cinema', 'Cinema'],
            ] as [string, string][]
          )
            .map(([v, rot]) => {
              const atual = c.janela ?? (c.janela43 ? '4:3' : '');
              return `<button type="button" role="radio" aria-checked="${atual === v}" class="${atual === v ? 'is-sel' : ''}" data-est-janela="${v}">${rot}</button>`;
            })
            .join('')}
        </div>
      </div>
      <div class="est-cartao est-linha">
        <div>
          <strong>Desgaste da fita</strong>
          <span>${PRESETS[p.fita.filtro].usaFita ? 'SP fica limpinha; EP parece gravada mil vezes' : 'Só muda nos estilos de fita (VHS e Hi8)'}</span>
        </div>
        <div class="est-seg est-seg-visor" role="radiogroup" aria-label="Modo da fita">
          ${(['SP', 'LP', 'EP'] as const)
            .map(
              (m) =>
                `<button type="button" role="radio" aria-checked="${c.modoFita === m}" class="${c.modoFita === m ? 'is-sel' : ''}" data-est-modo="${m}">${m}</button>`
            )
            .join('')}
        </div>
      </div>
    `;
  }
  if (p.painel === 'ritmo') {
    const marcas: Record<EstiloMontagem, number[]> = {
      FILME: [0, 66, 172, 214, 318],
      PASSEIO: [0, 20, 52, 74, 196, 214, 238, 262],
      VERAO: [0, 14, 26, 48, 60, 77, 92, 118, 131, 150, 171, 184, 210, 226, 251, 268, 290, 306],
      MEMORY: [0, 94, 188, 282],
      FLOW: [0, 47, 94, 141, 188, 235, 282],
      PULSE: [0, 23, 47, 70, 94, 117, 141, 164, 188, 211, 235, 258, 282, 305],
    };
    const bpm = p.ritmo && p.ritmo.confianca >= 0.2 ? `♩ ${Math.round(p.ritmo.bpm)} BPM` : 'sem batida marcada';
    return `
      <div class="est-painel-cab"><h2>Ritmo dos cortes</h2><span class="est-visor-txt">${bpm}</span></div>
      ${ORDEM_RITMOS
        .map((e) => {
          const media = mediaCenasPorEstilo(e);
          return `${e === 'FLOW' ? '<div class="est-subtitulo">Cortando na batida da música</div>' : ''}
          <button type="button" class="est-ritmo ${p.fita.estilo === e ? 'is-sel' : ''}" data-est-ritmo="${e}" aria-pressed="${p.fita.estilo === e}">
            <span class="est-ritmo-cab"><strong>${ESTILOS_INFO[e].nome}</strong><span>cenas de ~${media.toFixed(1).replace('.', ',')} s</span></span>
            <svg viewBox="0 0 326 30" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 15 Q 10 4 20 15 T 40 15 T 60 15 T 80 15 T 100 15 T 120 15 T 140 15 T 160 15 T 180 15 T 200 15 T 220 15 T 240 15 T 260 15 T 280 15 T 300 15 T 320 15" fill="none" stroke="#4a4642" stroke-width="2"/>
              ${marcas[e].map((x) => `<rect x="${x}" y="0" width="3" height="30" rx="1.5" fill="#e6a82e"/>`).join('')}
            </svg>
            <span class="est-ritmo-desc">${ESTILOS_INFO[e].descricao}</span>
          </button>`;
        })
        .join('')}
    `;
  }
  if (p.painel === 'trilha') {
    return `
      <div class="est-painel-cab"><h2>Trilha sonora</h2>${p.analisandoMusica ? '<span class="est-visor-txt">ouvindo a música...</span>' : ''}</div>
      <div class="est-cartao">
        <div class="est-cartao-cab"><strong>Nome da música</strong><em class="est-campo-dica">${formatarMinSeg(p.duracaoMusicaInteira)}</em></div>
        <span>Aparece na etiqueta da fita, na sua estante.</span>
        <label class="sr-only" for="est-nome-musica">Nome da música</label>
        <input type="text" class="est-entrada" id="est-nome-musica" maxlength="80" value="${escapeHtml(p.fita.nomeMusica || '')}" placeholder="sua música" />
      </div>
      <div class="est-duas">
        <label class="est-btn-contorno">
          <input type="file" id="est-trocar-musica" accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,audio/*,.mp4,.mov,.m4v,video/mp4,video/quicktime" />
          Trocar música
        </label>
        <button type="button" class="est-btn-contorno" id="est-abrir-trilhas" aria-expanded="false">Trilha da Rebobina</button>
      </div>
      <div class="est-trilhas" id="est-lista-trilhas" hidden>
        ${MIXTAPE_FAIXAS.map(
          (f) => `<button type="button" class="est-chip" data-est-mixtape="${f.id}">${escapeHtml(f.titulo)} <span>${f.bpm} BPM</span></button>`
        ).join('')}
      </div>
      <div class="est-cartao">
        <strong>Duração do clipe</strong>
        <span>Nos trechos curtos, o Rebobina escolhe a parte mais forte da música e termina na batida.</span>
        <div class="est-seg est-seg-3" role="radiogroup" aria-label="Duração do clipe">
          ${([
            ['inteira', 'Música inteira'],
            [60, '1 minuto'],
            [30, '30 segundos'],
          ] as [DuracaoAlvo, string][])
            .map(
              ([v, rot]) =>
                `<button type="button" role="radio" aria-checked="${p.duracaoAlvo === v}" class="${p.duracaoAlvo === v ? 'is-sel' : ''}" data-est-duracao="${v}">${rot}</button>`
            )
            .join('')}
        </div>
      </div>
    `;
  }
  return '';
}

/** Chaves de um toque embaixo da TV: o que mais se liga e desliga. */
function renderRapidos(): string {
  const c = previaAtual!.fita.carimbo!;
  const chaves: [keyof CarimboCamera, string, string][] = [
    ['ativo', 'Visor', 'SP, PLAY e o contador na tela'],
    ['mostrarAbertura', 'Título', 'Nome da fita no começo do vídeo'],
    ['fadeInicioFim', 'Fade', 'Abre e fecha o vídeo no escuro, com a música baixando junto'],
    ['assinatura', 'Assinatura', '“Gravado no Rebobina” nos últimos segundos do clipe'],
  ];
  const ligada = (k: keyof CarimboCamera) => (k === 'assinatura' ? c.assinatura !== false : Boolean(c[k]));
  return `
    <div class="est-rapidos" role="group" aria-label="Ligar e desligar">
      ${chaves
        .map(
          ([k, rot, dica]) =>
            `<span class="est-rapido-grupo"><button type="button" role="switch" class="est-rapido ${ligada(k) ? 'is-on' : ''}" data-est-rapido="${k}" aria-checked="${ligada(k)}" title="${dica}"><span class="est-mini-switch" aria-hidden="true"><span></span></span>${rot}</button>${
              k === 'ativo' && c.ativo
                ? `<span class="est-tam" role="radiogroup" aria-label="Tamanho do visor"><button type="button" role="radio" aria-checked="${Boolean(c.visorDiscreto)}" class="${c.visorDiscreto ? 'is-sel' : ''}" data-est-visor-tam="P" title="Visor pequeno">P</button><button type="button" role="radio" aria-checked="${!c.visorDiscreto}" class="${!c.visorDiscreto ? 'is-sel' : ''}" data-est-visor-tam="G" title="Visor grande">G</button></span>`
                : ''
            }</span>`
        )
        .join('')}
    </div>`;
}

function renderVolume(): string {
  return `
    <div class="est-volume">
      <button type="button" class="est-volume-btn" id="btn-mute" aria-label="${mudoAtivo ? 'Ligar o som' : 'Tirar o som'}">${mudoAtivo || volumeAtual === 0 ? ICONES_EST.mudo : ICONES_EST.som}</button>
      <input type="range" id="input-volume" min="0" max="1" step="0.05" value="${mudoAtivo ? 0 : volumeAtual}" aria-label="Volume" />
    </div>`;
}

let versaoFinal: '16:9' | '9:16' = '16:9';

function renderFinal(): string {
  const p = previaAtual!;
  const temTv = Boolean(p.mp4TvUrl);
  const temCel = Boolean(p.mp4CelularUrl);
  if (versaoFinal === '16:9' && !temTv) versaoFinal = '9:16';
  if (versaoFinal === '9:16' && !temCel) versaoFinal = '16:9';
  const vertical = versaoFinal === '9:16';
  const url = vertical ? p.mp4CelularUrl! : p.mp4TvUrl!;
  const slug = (p.fita.titulo || 'minha fita').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'fita';
  const ritmo = ESTILOS_INFO[p.fita.estilo]?.nome ?? '';
  const estilo = ERAS_ESTILO[p.fita.filtro]?.curto ?? '';
  // Compartilhar vídeo só funciona de verdade no celular (no computador, o natural é baixar)
  const podeEnviar = ehCelular && typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  // No celular, postar é o que a pessoa quer fazer: vira o botão principal (com a versão em pé, se houver)
  const compartilharPrimeiro = podeEnviar && ehCelular;
  const versaoPostar: '16:9' | '9:16' = compartilharPrimeiro && temCel ? '9:16' : versaoFinal;
  const baixar = (f: '16:9' | '9:16', destaque: boolean) => `
    <a class="${destaque ? 'est-btn-claro' : 'est-btn-contorno'} est-baixar" href="${f === '9:16' ? p.mp4CelularUrl : p.mp4TvUrl}" download="${slug}${f === '9:16' ? '-celular' : '-tv'}.mp4" data-baixar-mp4>
      ${f === '9:16' ? ICONES_EST.celularP : ICONES_EST.tvP} Baixar ${temTv && temCel ? (f === '9:16' ? 'celular' : 'TV') : 'vídeo'}
    </a>`;
  return `
    <section class="est est-final">
      <div class="est-cabeca">
        <div class="est-cabeca-txt">
          <h1 class="est-nome est-nome-fixo">${escapeHtml(p.fita.titulo)}</h1>
          <div class="est-meta">FITA PRONTA · ${formatarMinSeg(p.duracaoMusica)} · ${escapeHtml(ritmo.toUpperCase())} · ${escapeHtml(estilo.toUpperCase())}</div>
        </div>
      </div>

      <div class="est-tv ${vertical ? 'is-vertical' : ''}">
        <div class="est-tela ${vertical ? 'is-vertical' : ''}">
          <video id="player-final" class="est-video" src="${url}" playsinline preload="auto"></video>
          <div class="est-vidro" aria-hidden="true"></div>
          <button type="button" class="est-toque" id="est-toque" aria-label="Assistir">${ICONES_EST.play}</button>
        </div>
        <div class="est-tv-rodape">
          <span>REBOBINA</span>
          ${
            temTv && temCel
              ? `<div class="est-formato" role="radiogroup" aria-label="Qual versão assistir">
                  <button type="button" role="radio" aria-checked="${!vertical}" class="${!vertical ? 'is-sel' : ''}" data-final-versao="16:9">${ICONES_EST.tvP} TV</button>
                  <button type="button" role="radio" aria-checked="${vertical}" class="${vertical ? 'is-sel' : ''}" data-final-versao="9:16">${ICONES_EST.celularP} Celular</button>
                </div>`
              : `<span class="est-final-selo">${vertical ? 'CELULAR' : 'TV'}</span>`
          }
          <span class="est-led" aria-hidden="true"></span>
        </div>
      </div>

      <div class="est-transporte">
        <div class="est-tempo-linha">
          <span id="est-tempo">00:00</span>
          <div class="est-barra" id="tv-scrubber" role="slider" aria-label="Posição no vídeo" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="est-barra-cheia" id="tv-scrubber-fill"></div>
            <div class="est-barra-botao" id="est-barra-botao"></div>
          </div>
          <span id="est-total">${formatarMinSeg(p.duracaoMusica)}</span>
        </div>
        <div class="est-teclas">
          <button type="button" class="est-tecla" id="btn-rebobinar" aria-label="Voltar 5 segundos" title="Voltar 5 segundos">${ICONES_EST.rew}</button>
          <button type="button" class="est-tecla is-play" id="btn-play" aria-label="Tocar">${ICONES_EST.play}</button>
          <button type="button" class="est-tecla" id="btn-avancar" aria-label="Avançar 5 segundos" title="Avançar 5 segundos">${ICONES_EST.ff}</button>
        </div>
        ${renderVolume()}
      </div>

      <div class="est-final-acoes">
        <p class="est-final-aviso">Sua fita está gravada. ${compartilharPrimeiro ? 'Poste direto nos Stories ou mande no WhatsApp.' : 'Baixe o vídeo e poste onde quiser.'}</p>
        ${
          compartilharPrimeiro
            ? `<button type="button" class="est-btn-claro est-postar" id="btn-enviar-mp4">${ICONES_EST.enviar} ${versaoPostar === '9:16' ? 'Postar nos Stories / WhatsApp' : 'Enviar para WhatsApp / Instagram'}</button>`
            : ''
        }
        <div class="est-final-baixar ${temTv && temCel ? 'is-dois' : ''}">
          ${temTv && temCel ? baixar(versaoFinal, !compartilharPrimeiro) + baixar(vertical ? '16:9' : '9:16', false) : baixar(versaoFinal, !compartilharPrimeiro)}
        </div>
        ${podeEnviar && !compartilharPrimeiro ? `<button type="button" class="est-btn-contorno" id="btn-enviar-mp4">${ICONES_EST.enviar} Enviar ${temTv && temCel ? (vertical ? 'versão celular' : 'versão TV') : 'vídeo'}</button>` : ''}
        ${compartilharPrimeiro && versaoPostar === '16:9' && !temCel ? `<p class="est-final-dica">Para os Stories, a versão Celular (em pé) fica melhor: volte ao estúdio e grave em Celular.</p>` : ''}
      </div>

      <div class="est-extras">
        <button type="button" class="est-btn-contorno" id="btn-guardar-estante">${p.salvaNaEstante ? 'Guardada na estante ✓' : 'Guardar na estante'}</button>
        <button type="button" class="est-link" id="btn-abandonar-fita">Voltar ao estúdio para ajustar</button>
      </div>
    </section>
  `;
}

function renderEstudio(): string {
  const p = previaAtual!;
  const vertical = p.fita.formato === '9:16';
  const usaMotor = suportaWebGL2();
  const primeira = p.videoUrls[p.segmentos[0]?.clipeIndice ?? 0] ?? p.videoUrls[0] ?? '';
  const abas: [PainelEstudio, string, string][] = [
    ['estilo', 'Estilo', ICONES_EST.tv],
    ['ritmo', 'Ritmo', ICONES_EST.ritmo],
    ['trilha', 'Trilha', ICONES_EST.notaP],
  ];
  return `
    <section class="est">
      <div class="est-esquerda">
      <div class="est-cabeca">
        <div class="est-cabeca-txt">
          <label class="sr-only" for="est-nome">Nome da fita</label>
          <input id="est-nome" class="est-nome" maxlength="42" value="${escapeHtml(p.fita.titulo)}" />
          <label class="sr-only" for="est-data-lugar">Data e lugar na abertura</label>
          <input id="est-data-lugar" class="est-data-lugar" maxlength="40" value="${escapeHtml(p.fita.carimbo?.dataLugarTexto || '')}" placeholder="+ data e lugar (opcional)" title="Aparece embaixo do título, na abertura do vídeo" />
          <div class="est-meta" id="est-meta">${renderMetaEstudio()}</div>
        </div>
        <button type="button" class="est-icone-btn" id="btn-renomear" aria-label="Renomear a fita">${ICONES_EST.lapis}</button>
      </div>

      <div class="est-tv ${vertical ? 'is-vertical' : ''}">
        <div class="est-tela ${vertical ? 'is-vertical' : ''}">
          ${[0, 1]
            .map(
              (n) => `<video id="player-stage-video${n === 0 ? '' : '-b'}" data-deck="${n}" class="est-video est-fonte" ${n === 0 ? `src="${primeira}"` : ''} muted playsinline preload="auto"></video>`
            )
            .join('')}
          ${usaMotor ? '<canvas id="player-stage-canvas" class="est-video"></canvas>' : ''}
          <div class="est-scan" aria-hidden="true"></div>
          <div class="est-vidro" aria-hidden="true"></div>
          <div id="osd-camada">${renderOsdEstudio()}</div>
          <button type="button" class="est-toque" id="est-toque" aria-label="Tocar a fita">${ICONES_EST.play}</button>
        </div>
        <div class="est-tv-rodape">
          <span>REBOBINA</span>
          <div class="est-formato" role="radiogroup" aria-label="Formato da tela">
            <button type="button" role="radio" aria-checked="${!vertical}" class="${!vertical ? 'is-sel' : ''}" data-est-formato="16:9">${ICONES_EST.tvP} TV</button>
            <button type="button" role="radio" aria-checked="${vertical}" class="${vertical ? 'is-sel' : ''}" data-est-formato="9:16">${ICONES_EST.celularP} Celular</button>
          </div>
          <span class="est-led" aria-hidden="true"></span>
        </div>
      </div>

      <div class="est-transporte">
        <div class="est-tempo-linha">
          <span id="est-tempo">00:00</span>
          <div class="est-barra" id="tv-scrubber" role="slider" aria-label="Posição na fita" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="est-barra-cheia" id="tv-scrubber-fill"></div>
            <div class="est-barra-botao" id="est-barra-botao"></div>
          </div>
          <span id="est-total">${formatarMinSeg(p.duracaoMusica)}</span>
        </div>
        <div class="est-teclas">
          <button type="button" class="est-tecla" id="btn-inicio" aria-label="Voltar ao início" title="Voltar ao início">${ICONES_EST.inicio}</button>
          <button type="button" class="est-tecla" id="btn-rebobinar" aria-label="Voltar 5 segundos" title="Voltar 5 segundos">${ICONES_EST.rew}</button>
          <button type="button" class="est-tecla is-play" id="btn-play" aria-label="Tocar">${ICONES_EST.play}</button>
          <button type="button" class="est-tecla" id="btn-avancar" aria-label="Avançar 5 segundos">${ICONES_EST.ff}</button>
          <button type="button" class="est-tecla is-mostarda is-texto" id="btn-reembaralhar" title="Sorteia de novo quais trechos dos vídeos entram em cada corte">${ICONES_EST.misturar}<span>Remontar</span></button>
        </div>
        ${renderVolume()}
        ${renderRapidos()}
      </div>
      </div>

      <nav class="est-abas" aria-label="Ajustes da fita">
        ${abas
          .map(
            ([id, rot, ic]) =>
              `<button type="button" class="est-aba ${p.painel === id ? 'is-sel' : ''}" data-aba="${id}" aria-pressed="${p.painel === id}">${ic}<span class="est-aba-rot"><em>${abas.findIndex((a) => a[0] === id) + 1}</em>${rot}</span></button>`
          )
          .join('')}
      </nav>

      <div class="est-painel" id="painel-estudio">${renderPainelEstudio()}</div>

      <div class="est-extras">
        <button type="button" class="est-btn-contorno" id="btn-guardar-estante">${p.salvaNaEstante ? 'Guardada na estante ✓' : 'Guardar na estante'}</button>
        <button type="button" class="est-link" id="btn-est-restaurar">Restaurar os ajustes iniciais</button>
      </div>

      <div class="est-barra-rec">
        <button type="button" class="est-btn-rec" id="btn-exportar-mp4"><span aria-hidden="true"></span>Gravar fita</button>
      </div>

      <dialog class="est-folha" id="folha-sair">
        <h2>Sair do estúdio?</h2>
        <p>Seus vídeos e a música continuam escolhidos. Você volta para trocar o que quiser e monta a fita de novo.</p>
        <div class="est-folha-botoes">
          <button type="button" class="est-btn-claro" id="sair-trocar">Trocar vídeos ou música</button>
          <button type="button" class="est-btn-contorno" id="sair-descartar">Descartar esta fita</button>
          <button type="button" class="est-link" id="sair-cancelar">Continuar editando</button>
        </div>
      </dialog>

      <dialog class="est-folha" id="folha-formato">
        <h2>Gravar para onde?</h2>
        <p>Escolha o formato do vídeo. Dá para gravar os dois.</p>
        <div class="est-folha-opcoes">
          <button type="button" data-gravar-formato="16:9" class="${p.fita.formato === '16:9' ? 'is-sel' : ''}">${ICONES_EST.tvG}<strong>TV</strong><span>deitado, para YouTube e TV</span></button>
          <button type="button" data-gravar-formato="9:16" class="${p.fita.formato === '9:16' ? 'is-sel' : ''}">${ICONES_EST.celular}<strong>Celular</strong><span>em pé, para Reels e Status</span></button>
          <button type="button" data-gravar-formato="AMBOS" class="${p.fita.formato === 'AMBOS' ? 'is-sel' : ''}">${ICONES_EST.dois}<strong>Os dois</strong><span>grava as duas versões</span></button>
        </div>
        <button type="button" class="est-btn-contorno" id="folha-cancelar">Cancelar</button>
      </dialog>

      <audio id="player-audio" src="${p.musicaUrl}" preload="auto"></audio>
    </section>
  `;
}




function labelFormato(formato: AspectoVideo): string {
  if (formato === '9:16') return 'CELULAR';
  if (formato === 'AMBOS') return 'TV + CELULAR';
  return 'TV';
}

function renderBotaoRadioEspera(): string {
  const tocando = radioVhs97.estaTocando();
  return `
    <button
      type="button"
      class="radio-wait-btn ${tocando ? 'is-on' : ''}"
      id="btn-toggle-radio"
      title="${tocando ? 'Parar Rádio da Rebobina' : 'Ouvir Rádio da Rebobina'}"
      aria-label="${tocando ? 'Parar Rádio da Rebobina' : 'Ouvir Rádio da Rebobina'}"
    >
      <span class="radio-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
      <span class="radio-icone" aria-hidden="true">${
        tocando
          ? '<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" rx="1.2" fill="currentColor"/></svg>'
          : '<svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 1v8l7-4z" fill="currentColor"/></svg>'
      }</span>
    </button>
  `;
}

function renderFitaVhsAnimadaSvg(pct: number): string {
  const raioEsq = Math.max(15, 29 - (pct / 100) * 13);
  const raioDir = Math.min(29, 16 + (pct / 100) * 13);
  return `
    <svg class="vhs-cassette-anim" viewBox="0 0 260 144" fill="none">
      <rect x="8" y="8" width="244" height="128" rx="8" fill="#181716" stroke="#47433e" stroke-width="2.5"/>
      <rect x="10" y="10" width="240" height="20" rx="4" fill="#232120" stroke="#363330" stroke-width="1.2"/>
      <line x1="10" y1="30" x2="250" y2="30" stroke="#4a4640" stroke-width="1.5"/>

      <circle cx="76" cy="66" r="33" fill="#0d0c0c" stroke="#33302c" stroke-width="1.5"/>
      <circle cx="76" cy="66" r="${raioEsq}" fill="#3a2c24"/>
      <g class="vhs-reel-left">
        <circle cx="76" cy="66" r="12" fill="#f4efe6"/>
        <circle cx="76" cy="66" r="5" fill="#161616"/>
        <line x1="76" y1="54" x2="76" y2="78" stroke="#161616" stroke-width="2.2"/>
        <line x1="64" y1="66" x2="88" y2="66" stroke="#161616" stroke-width="2.2"/>
      </g>

      <rect x="115" y="42" width="30" height="54" rx="3" fill="#f4efe6"/>
      <rect x="115" y="82" width="30" height="4" fill="#e6a82e"/>
      <rect x="115" y="86" width="30" height="4" fill="#d94e34"/>
      <rect x="115" y="90" width="30" height="4" fill="#1f7a8c"/>
      <text x="130" y="57" text-anchor="middle" fill="#1c1b1a" font-family="monospace" font-size="8" font-weight="bold">VHS</text>
      <text x="130" y="69" text-anchor="middle" fill="#5c5750" font-family="monospace" font-size="7">E-180</text>

      <circle cx="184" cy="66" r="33" fill="#0d0c0c" stroke="#33302c" stroke-width="1.5"/>
      <circle cx="184" cy="66" r="${raioDir}" fill="#3a2c24"/>
      <g class="vhs-reel-right">
        <circle cx="184" cy="66" r="12" fill="#f4efe6"/>
        <circle cx="184" cy="66" r="5" fill="#161616"/>
        <line x1="184" y1="54" x2="184" y2="78" stroke="#161616" stroke-width="2.2"/>
        <line x1="172" y1="66" x2="196" y2="66" stroke="#161616" stroke-width="2.2"/>
      </g>

      <rect x="28" y="110" width="204" height="16" rx="3" fill="#121110" stroke="#2c2926" stroke-width="1.2"/>
    </svg>
  `;
}

function capturarFrameDoVideo(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    let feito = false;
    const limpar = () => URL.revokeObjectURL(url);
    const desistir = setTimeout(() => {
      if (feito) return;
      feito = true;
      limpar();
      resolve(null);
    }, 5000);
    const resolver = (r: string | null) => {
      if (feito) return;
      feito = true;
      clearTimeout(desistir);
      limpar();
      resolve(r);
    };

    video.onloadeddata = () => {
      video.currentTime = Math.min(0.8, (video.duration || 1) * 0.25);
    };
    // O Safari do iPhone só carrega a imagem depois de um play (mudo e dentro da página é permitido)
    if (ehSafari) {
      video.onloadedmetadata = () => {
        void video.play().then(() => {
          video.pause();
          video.currentTime = Math.min(0.8, (video.duration || 1) * 0.25);
        }).catch(() => undefined);
      };
    }

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolver(canvas.toDataURL('image/jpeg', 0.82));
          return;
        }
      } catch {
        // sem miniatura
      }
      resolver(null);
    };

    video.onerror = () => resolver(null);
  });
}

function garantirFitaNaEstante(fita: FitaProjeto) {
  const copia = { ...fita, carimbo: fita.carimbo ? { ...fita.carimbo } : undefined };
  const i = estante.findIndex((item) => item.id === fita.id);
  if (i >= 0) estante[i] = { ...estante[i], ...copia, gravadas: estante[i].gravadas ?? copia.gravadas };
  else estante = [copia, ...estante];
  salvarEstante(estante);
}

/** Guarda a fita na estante e, se já foi gravada, o MP4 no aparelho (para baixar de novo depois). */
async function guardarFitaComVideos(): Promise<void> {
  const p = previaAtual;
  if (!p) return;
  garantirFitaNaEstante(p.fita);
  p.salvaNaEstante = true;
  const gravadas: VersaoFita[] = [];
  for (const [versao, url] of [
    ['16:9', p.mp4TvUrl],
    ['9:16', p.mp4CelularUrl],
  ] as [VersaoFita, string | null][]) {
    if (!url) continue;
    try {
      const blob = await (await fetch(url)).blob();
      if (!p.fita.capa && versao === (p.fita.formato === '9:16' ? '9:16' : '16:9')) {
        const capa = await capaDoVideo(blob);
        if (capa) {
          p.fita.capa = capa;
          const i = estante.findIndex((f) => f.id === p.fita.id);
          if (i >= 0) estante[i].capa = capa;
          salvarEstante(estante);
          if (tela === 'estante') render();
        }
      }
      if (await guardarMp4(p.fita.id, versao, blob)) gravadas.push(versao);
    } catch {
      // sem espaço ou sem permissão: a fita fica na estante só com as informações
    }
  }
  if (gravadas.length) {
    p.fita.gravadas = gravadas;
    const i = estante.findIndex((f) => f.id === p.fita.id);
    if (i >= 0) estante[i].gravadas = gravadas;
    salvarEstante(estante);
  }
}

/** Nome da música a partir do arquivo: sem extensão, sem número de faixa, sem sublinhados. */
function limparNomeMusica(nomeArquivo: string): string {
  return (
    nomeArquivo
      .replace(/\.[^/.]+$/, '')
      .replace(/^\s*\d{1,3}\s*[-._)]\s*/, '')
      .replace(/_/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim() || nomeArquivo
  );
}

function renderSobre(): string {
  return `
    <dialog class="sobre-dialog" id="dialog-sobre">
      <div class="sobre-cabeca">
        <strong>Sobre o Rebobina</strong>
        <button type="button" class="sobre-fechar" id="btn-fechar-sobre" aria-label="Fechar">✕</button>
      </div>
      <p class="sobre-slogan">Rebobine o que você viveu.</p>
      <p class="sobre-intro">Sabe aqueles vídeos soltos esquecidos na galeria? O Rebobina junta tudo com uma música, corta no ritmo e devolve como uma fita de verdade, com a textura de VHS, Hi8 ou Super 8 dos anos 90. Sem linha do tempo, sem complicação: você assiste, ajusta se quiser e guarda na estante.</p>
      <p class="sobre-destaque">Suas memórias continuam suas. Os vídeos são processados no seu aparelho e não são enviados para nenhum servidor.</p>
      <dl class="sobre-lista">
        <dt>Vídeos</dt>
        <dd>Até 30 por fita; os vídeos mais longos rendem mais cenas, sem repetir trechos. MP4 e MOV do celular funcionam direto; AVI e formatos antigos de câmera são convertidos antes no computador (demora mais).</dd>
        <dt>Música</dt>
        <dd>MP3, WAV, M4A ou OGG, ou o som de um vídeo seu (de um show que você filmou, por exemplo). O clipe dura o mesmo que a música, e os cortes seguem as batidas dela.</dd>
        <dt>Duração</dt>
        <dd>A música inteira, até 7 minutos (4 no iPhone). Se ela passar disso, o clipe termina num momento calmo perto do limite, com fade. Também dá para escolher só 1 minuto ou 30 segundos, com a parte mais forte da música.</dd>
        <dt>Arquivo final</dt>
        <dd>MP4 (H.264 + AAC) em 1280×720 para TV ou 720×1280 para celular, cerca de 35 MB por minuto.</dd>
        <dt>Funciona offline</dt>
        <dd>Depois da primeira visita, dá para instalar como app e usar sem internet.</dd>
      </dl>
      <div class="sobre-autor">
        <span class="sobre-autor-icone" aria-hidden="true">${ICONES_EST.fitaP}</span>
        <p>Feito por <strong>Vinícius Costa</strong>.<br />O Rebobina ainda está em teste: se algo der errado ou se tiver uma ideia, <a class="sobre-contato" href="${linkContato('Rebobina: feedback')}" aria-label="Mandar um e-mail para quem criou o Rebobina" title="Mandar um e-mail">me conta ${ICONES_EST.carta}</a></p>
      </div>
      <div class="sobre-links">
        <button type="button" class="sobre-link" id="btn-sobre-exemplo">Ver uma fita de exemplo ▶</button>
        <a class="sobre-link" href="https://github.com/cvviniciuscosta-coder/rebobina-app" target="_blank" rel="noopener">Ver o código no GitHub ↗</a>
      </div>
      <p class="sobre-rodape">Rebobina · versão 1.1 · em teste</p>
    </dialog>
  `;
}

function render() {
  const app = document.querySelector<HTMLDivElement>('#app')!;

  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <button type="button" class="brand-botao" id="btn-logo" aria-label="Rebobina: ir para a página inicial"><img src="/topo_semleg.png" alt="Rebobina" class="brand-logo" /></button>
        <div class="topbar-acoes">
          <nav class="topo-painel" aria-label="Navegação">
            ${
              tela !== 'estante' && tela !== 'inicio'
                ? `<button type="button" class="topo-btn" id="btn-topo-voltar" aria-label="Voltar" title="Voltar">${ICONES_EST.voltar}</button>`
                : ''
            }
            <button type="button" class="topo-btn" id="btn-sobre" aria-label="Sobre o Rebobina" title="Sobre o Rebobina">${ICONES_EST.info}</button>
            ${
              tela !== 'estante'
                ? `<button type="button" class="topo-btn is-estante" id="btn-voltar" aria-label="Estante" title="Sua estante">${ICONES_EST.fitas}</button>`
                : ''
            }
          </nav>
          ${
            tela === 'estante' || tela === 'inicio'
              ? `<button type="button" class="topo-cta" id="btn-nova-fita">
                   <span class="topo-cta-icone">${ICONES_EST.fitaP}</span>
                   <span class="topo-cta-txt"><span class="topo-cta-longo">Gravar fita nova</span><span class="topo-cta-curto">Nova fita</span></span>
                 </button>`
              : ''
          }
        </div>
      </header>
      ${renderSobre()}
      <div class="vhs-stripes" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>

      <main>
        ${
          tela === 'estante'
            ? renderEstante()
            : tela === 'inicio'
              ? renderInicio()
              : tela === 'nova-fita'
              ? renderNovaFita()
              : renderPrevia()
        }
      </main>
      ${
        tela === 'estante' || tela === 'nova-fita' || tela === 'inicio'
          ? `<footer class="rodape">
               <div class="vhs-stripes rodape-listras" aria-hidden="true"><span></span><span></span><span></span></div>
               <p>Feito por Vinícius Costa · <button type="button" class="rodape-sobre" id="btn-rodape-sobre">sobre o Rebobina</button></p>
             </footer>`
          : ''
      }
    </div>
  `;

  bindEvents();
}

/** Recado curto para quem abre no iPhone, onde o app ainda está em teste. */
function avisoIPhone(): string {
  if (!ehIOS) return '';
  return `<p class="aviso-beta"><strong>No iPhone o Rebobina ainda está em teste.</strong> Ao escolher os vídeos, marque os que quiser e toque em <strong>Adicionar</strong>, no canto de cima. Prefira poucos vídeos curtos e, se algo der errado, toque em “Copiar detalhes” e me mande.</p>`;
}

/**
 * Apresentação do app: TV tocando uma fita, slogan e os caminhos.
 * Sem fitas, é a primeira tela; com fitas, abre pelo logo e o botão principal leva à estante.
 */
function renderInicio(): string {
  const cartaoNova = `
    <button type="button" class="ent-passo ent-videos shelf-nova" id="btn-nova-fita-empty">
      <span class="ent-icone is-destaque">${ICONES_EST.fita}</span>
      <span class="ent-texto">
        <strong>${estante.length ? 'Gravar uma fita nova' : 'Gravar a primeira fita'}</strong>
        <span class="ent-dica">Junte vídeos e uma música. A gente monta o clipe.</span>
      </span>
    </button>`;

  const cartaoEstante = `
    <button type="button" class="ent-passo ent-videos shelf-nova" id="btn-ver-estante">
      <span class="ent-icone is-destaque">${ICONES_EST.fitas}</span>
      <span class="ent-texto">
        <strong>Ver minha estante</strong>
        <span class="ent-dica">${estante.length} ${estante.length === 1 ? 'fita guardada' : 'fitas guardadas'}</span>
      </span>
    </button>`;

  const botaoExemplo = `
    <button type="button" class="shelf-exemplo" id="btn-exemplo">
      <span class="shelf-exemplo-icone" aria-hidden="true">${ICONES_EST.play}</span>
      <span><strong>Ver com vídeos de exemplo</strong><span>Sem vídeos à mão? A gente monta uma fita de demonstração.</span></span>
    </button>`;

  // Topo da página inicial: sempre igual, com a TV tocando uma fita e os dois caminhos
  const hero = `
    <section class="home-hero">
      <div class="home-tv" aria-label="Exemplo de fita gravada no Rebobina">
        <div class="home-tv-tela">
          <video src="/demo.mp4" poster="/demo-capa.jpg" autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>
        </div>
        <div class="home-tv-base"><span>REBOBINA</span><i aria-hidden="true"></i></div>
      </div>
      <div class="home-texto">
        <p class="shelf-slogan">Rebobine o que você viveu.</p>
        <h1 class="ent-titulo">Seus vídeos soltos viram uma fita</h1>
        <p class="ent-sub">Junte os vídeos do celular ou da câmera antiga e uma música. O Rebobina corta no ritmo e devolve tudo com cara de VHS dos anos 90.</p>
        ${avisoIPhone()}
        ${estante.length ? cartaoEstante : cartaoNova}
        ${botaoExemplo}
        <p class="ent-privacidade shelf-privacidade">Seus vídeos não saem do seu aparelho.</p>
      </div>
    </section>`;
  return hero;
}

function renderEstante(): string {
  if (estante.length === 0) return renderInicio();

  return `
    <section class="ent shelf">
      <div class="shelf-cabeca">
        <div>
          <h2 class="ent-titulo">Sua estante</h2>
          <p class="shelf-slogan">Suas memórias merecem um clipe.</p>
        </div>
        <span class="shelf-conta">${estante.length} ${estante.length === 1 ? 'FITA' : 'FITAS'}</span>
      </div>
      <ul class="shelf-lista">
        ${estante
          .map((fita) => {
            const aberta = fichaAbertaId === fita.id;
            const editandoMusica = editandoMusicaId === fita.id;
            const ritmo = ESTILOS_INFO[fita.estilo]?.nome ?? fita.estilo;
            const estilo = ERAS_ESTILO[fita.filtro]?.curto ?? FILTROS_INFO[fita.filtro]?.nome ?? '';
            const arquivosLista = fita.nomesArquivos?.length
              ? fita.nomesArquivos.join(' · ')
              : `${fita.quantidadeClipes} vídeo(s)`;
            return `
          <li class="shelf-fita ${fita.capa ? 'tem-capa' : ''}" style="--cor-etiqueta: ${fita.corEtiqueta}">
            ${
              fita.capa
                ? `<button type="button" class="shelf-capa ${fita.formato === '9:16' ? 'is-em-pe' : ''}" ${fita.gravadas?.length ? `data-assistir-fita="${fita.id}" data-versao="${fita.gravadas[0]}"` : 'tabindex="-1"'} aria-label="Assistir ${escapeHtml(fita.titulo)}"><img src="${fita.capa}" alt="" /><span class="shelf-capa-play" aria-hidden="true">${ICONES_EST.play}</span></button>`
                : ''
            }
            <div class="shelf-etiqueta">
              <div class="shelf-faixas" aria-hidden="true"><span></span><span></span><span></span></div>
              <div class="shelf-etiqueta-corpo">
                <div class="shelf-topo">
                  <span>${escapeHtml(fita.criadoEm)} · ${fita.quantidadeClipes} ${fita.quantidadeClipes === 1 ? 'VÍDEO' : 'VÍDEOS'}</span>
                  <span>${labelFormato(fita.formato)}</span>
                </div>
                <div class="shelf-titulo">${escapeHtml(fita.titulo)}</div>
                ${
                  editandoMusica
                    ? `<div class="shelf-musica">
                        <input type="text" class="shelf-musica-input" id="input-editar-musica-${fita.id}" maxlength="60" value="${escapeHtml(fita.nomeMusica)}" aria-label="Nome da música" />
                        <button type="button" class="shelf-acao" data-salvar-musica="${fita.id}" aria-label="Salvar nome da música">${ICONES.check}</button>
                      </div>`
                    : `<div class="shelf-musica">
                        <span>♪ ${escapeHtml(fita.nomeMusica)}</span>
                        <button type="button" class="shelf-acao is-pequena" data-editar-musica="${fita.id}" aria-label="Editar nome da música">${ICONES_EST.lapis}</button>
                      </div>`
                }
              </div>
            </div>
            <div class="shelf-rodape">
              <span class="shelf-tags">${escapeHtml(estilo)} · ${escapeHtml(ritmo)}</span>
              <span class="shelf-acoes">
                ${
                  fita.gravadas?.length
                    ? `<button type="button" class="shelf-acao" data-assistir-fita="${fita.id}" data-versao="${fita.gravadas[0]}" aria-label="Assistir" title="Assistir">${ICONES_EST.assistirL}</button>
                       ${fita.gravadas
                         .map((v) => {
                           const rot = fita.gravadas!.length > 1 ? (v === '9:16' ? 'Baixar versão celular' : 'Baixar versão TV') : 'Baixar';
                           return `<button type="button" class="shelf-acao" data-baixar-fita="${fita.id}" data-versao="${v}" aria-label="${rot}" title="${rot}">${ICONES_EST.baixarL}${fita.gravadas!.length > 1 ? `<small>${v === '9:16' ? 'CEL' : 'TV'}</small>` : ''}</button>`;
                         })
                         .join('')}`
                    : ''
                }
                <button type="button" class="shelf-acao" data-toggle-ficha="${fita.id}" aria-expanded="${aberta}" aria-label="Ficha da fita" title="Ficha da fita">${ICONES_EST.fichaL}</button>
                <button type="button" class="shelf-acao is-perigo" data-excluir-fita="${fita.id}" aria-label="Excluir fita" title="Excluir fita">${ICONES_EST.lixoL}</button>
              </span>
            </div>
            ${
              aberta
                ? `<div class="shelf-ficha">
                    <div><strong>Aparência:</strong> ${escapeHtml(FILTROS_INFO[fita.filtro]?.nome ?? '')}</div>
                    <div><strong>Vídeos usados:</strong> ${escapeHtml(arquivosLista)}</div>
                    <div class="shelf-ficha-nota">Os vídeos ficam no seu aparelho. Para gravar esta fita de novo, escolha-os outra vez.</div>
                  </div>`
                : ''
            }
          </li>`;
          })
          .join('')}
      </ul>
      <dialog class="est-folha est-folha-pequena" id="folha-excluir">
        <h2>Excluir esta fita?</h2>
        <p id="folha-excluir-texto"></p>
        <div class="est-folha-botoes">
          <button type="button" class="est-btn-perigo" id="excluir-confirmar">Excluir fita</button>
          <button type="button" class="est-link" id="excluir-cancelar">Cancelar</button>
        </div>
      </dialog>
      <dialog class="est-folha shelf-assistir" id="dialog-assistir">
        <video id="video-assistir" controls playsinline></video>
        <button type="button" class="est-btn-contorno" id="fechar-assistir">Fechar</button>
      </dialog>
    </section>
  `;
}


function renderNovaFita(): string {
  const qtd = rascunho.videos.length;
  const temMusica = rascunho.musica !== null;
  const usaTrilha = rascunho.modoAudio === 'mixtape';
  const pronto = qtd > 0 && (usaTrilha || temMusica);
  const nomeTrilha = MIXTAPE_FAIXAS.find((f) => f.id === rascunho.mixtapeId)?.titulo ?? '';

  return `
    <section class="ent">
      <h1 class="ent-titulo">Gravar uma fita nova</h1>
      <p class="ent-sub">Junte os vídeos e uma música. O resto a gente monta, e você ajusta depois, assistindo.</p>
      ${avisoIPhone()}

      <div class="ent-passo ent-nome">
        <div class="ent-linha">
          <span class="ent-icone">${ICONES_EST.etiquetaL}</span>
          <span class="ent-texto">
            <span class="ent-num">ETIQUETA</span>
            <strong>Nome da fita</strong>
            <span class="ent-dica">Aparece na abertura do vídeo e na sua estante</span>
          </span>
        </div>
        <label class="sr-only" for="input-titulo">Nome da fita</label>
        <input type="text" class="ent-nome-input" id="input-titulo" maxlength="42" placeholder="minha fita" value="${escapeHtml(rascunho.titulo)}" autocomplete="off" />
      </div>

      <label class="ent-passo ent-videos ${qtd ? 'is-ok' : ''}">
        <input type="file" id="input-videos" accept="${ehCelular ? 'video/*,' : ''}.mp4,.mov,.m4v,.avi,.webm,.mkv,.3gp,.mts,.m2ts,.wmv,.mpg,.mpeg" multiple />
        <span class="ent-icone is-destaque">${ICONES_EST.fita}</span>
        <span class="ent-texto">
          <span class="ent-num">PASSO 1</span>
          <strong>${qtd ? `${qtd} ${qtd === 1 ? 'vídeo escolhido' : 'vídeos escolhidos'}` : 'Escolher os vídeos'}</strong>
          <span class="ent-dica">${
            qtd
              ? escapeHtml(rascunho.videos.map((f) => f.name).join(' · '))
              : 'Do celular, da Handycam ou da Cyber-shot · até 30'
          }</span>
        </span>
      </label>

      <div class="ent-passo ent-trilha ${pronto && qtd ? '' : ''}">
        <div class="ent-linha">
          <span class="ent-icone">${ICONES_EST.nota}</span>
          <span class="ent-texto">
            <span class="ent-num">PASSO 2</span>
            <strong>Escolher a trilha</strong>
            <span class="ent-dica">${
              usaTrilha
                ? `Trilha da Rebobina: ${escapeHtml(nomeTrilha)}`
                : temMusica
                  ? `♪ ${escapeHtml(rascunho.musica!.name)}`
                  : 'MP3, WAV, M4A ou o som de um vídeo · ou use uma trilha nossa'
            }</span>
          </span>
        </div>
        <div class="ent-botoes">
          <label class="ent-btn ${!usaTrilha && temMusica ? 'is-ativo' : ''}" data-modo-audio="arquivo">
            <input type="file" id="input-musica" accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,audio/*,.mp4,.mov,.m4v,video/mp4,video/quicktime" />
            Minha música
          </label>
          <button type="button" class="ent-btn ${usaTrilha ? 'is-ativo' : ''}" data-modo-audio="mixtape">Trilha da Rebobina</button>
        </div>
      </div>

      <div class="ent-rodape">
        <p class="ent-privacidade">Seus vídeos não saem do seu aparelho.</p>
        <button type="button" class="est-btn-claro ent-assistir" id="btn-gerar" ${pronto && !processando ? '' : 'disabled'}>
          ${ICONES_EST.play} ${processando ? (usaTrilha ? 'Gravando a trilha da Rebobina...' : 'Preparando...') : 'Assistir minha fita'}
        </button>
      </div>
    </section>
  `;
}

function renderPrevia(): string {
  if (!previaAtual) return '';
  const { fita, mp4TvUrl, mp4CelularUrl, progressoPct, statusRender } = previaAtual;
  const renderizando = statusRender.length > 0;
  const urlPrincipal = fita.formato === '9:16' ? mp4CelularUrl : mp4TvUrl;
  const pronto = fita.formato === 'AMBOS' ? Boolean(mp4TvUrl && mp4CelularUrl) : Boolean(urlPrincipal);
  if (!renderizando) return pronto ? renderFinal() : renderEstudio();

  // Gravando: cartão com a fita girando, progresso e curiosidades
  const filtroNome = ERAS_ESTILO[fita.filtro]?.curto ?? FILTROS_INFO[fita.filtro]?.nome ?? '';
  return `
    <section class="creator-box">
      <div class="section-header" style="margin-bottom: 0; flex-wrap: wrap; gap: 10px;">
        <div>
          <h1 class="est-nome est-nome-fixo">${escapeHtml(fita.titulo)}</h1>
          <div class="est-meta">${montando ? 'MONTANDO' : 'GRAVANDO'} · ${escapeHtml((ESTILOS_INFO[fita.estilo]?.nome ?? fita.estilo).toUpperCase())} · ${escapeHtml(filtroNome.toUpperCase())} · ${escapeHtml(labelFormato(fita.formato))}</div>
        </div>
      </div>
        <div class="vhs-progress-card">
          <div class="vhs-progress-top" id="radio-wait-slot">
            ${renderBotaoRadioEspera()}
          </div>
          <div id="vhs-anim-slot">${renderFitaVhsAnimadaSvg(progressoPct)}</div>
          <div style="width: 100%; display: flex; justify-content: space-between; font-size: 0.9rem;">
            <strong id="render-status-text">${escapeHtml(statusRender)}</strong>
            <span id="render-pct-text" style="color: var(--stripe-mustard); font-weight: 700;">${progressoPct}%</span>
          </div>
          <div class="render-progress-track">
            <div class="render-progress-fill" id="render-progress-fill" style="width: ${progressoPct}%"></div>
          </div>
          <p class="render-eta"><span id="render-eta">${escapeHtml(textoTempoRestante())}</span>${ehCelular ? ' · deixe esta tela aberta e o celular desbloqueado' : ''}</p>
          <div class="render-cancelar">
            <button type="button" class="est-btn-contorno render-parar" id="btn-cancelar-gravacao"><span class="render-parar-icone" aria-hidden="true"></span>${montando ? 'Parar e voltar' : 'Parar gravação'}</button>
            <span>${montando ? 'Você volta para escolher os vídeos e a música.' : 'Você volta ao estúdio com tudo como estava.'}</span>
          </div>
          <div class="vcr-display-box">
            <div class="vcr-display-header">
              <span>● REC · HI-FI STEREO</span>
              <span>CURIOSIDADE VHS</span>
            </div>
            <div class="vcr-display-text" id="trivia-text">${escapeHtml(CURIOSIDADES_EPOCA[indiceCuriosidade])}</div>
          </div>
        </div>
    </section>
  `;
}

function iniciarRotacaoCuriosidades() {
  pararRotacaoCuriosidades();
  timerCuriosidade = window.setInterval(() => {
    indiceCuriosidade = (indiceCuriosidade + 1) % CURIOSIDADES_EPOCA.length;
    const el = document.getElementById('trivia-text');
    if (el) {
      el.textContent = CURIOSIDADES_EPOCA[indiceCuriosidade];
    }
  }, 8500);
}

function pararRotacaoCuriosidades() {
  if (timerCuriosidade !== null) {
    clearInterval(timerCuriosidade);
    timerCuriosidade = null;
  }
}

function limparRecursosPreviaAtual() {
  pararLoopTela();
  if (!previaAtual) return;
  previaAtual.videoUrls.forEach((u) => URL.revokeObjectURL(u));
  URL.revokeObjectURL(previaAtual.musicaUrl);
  if (previaAtual.mp4TvUrl) URL.revokeObjectURL(previaAtual.mp4TvUrl);
  if (previaAtual.mp4CelularUrl) URL.revokeObjectURL(previaAtual.mp4CelularUrl);
  previaAtual = null;
}

function bindEvents() {
  const dialogSobre = document.getElementById('dialog-sobre') as HTMLDialogElement | null;
  document.getElementById('btn-sobre')?.addEventListener('click', () => dialogSobre?.showModal());
  document.getElementById('btn-rodape-sobre')?.addEventListener('click', () => dialogSobre?.showModal());
  // Logo: volta para a página inicial (a estante), do mesmo jeito que o botão da estante
  // Logo: abre a apresentação do app (no meio de uma fita, sai pelo caminho normal da estante)
  document.getElementById('btn-logo')?.addEventListener('click', () => {
    if (tela === 'previa' || tela === 'nova-fita') document.getElementById('btn-voltar')?.click();
    if (tela === 'previa') return;
    tela = estante.length ? 'inicio' : 'estante';
    render();
    window.scrollTo({ top: 0 });
  });
  document.getElementById('btn-ver-estante')?.addEventListener('click', () => {
    tela = 'estante';
    render();
    window.scrollTo({ top: 0 });
  });
  document.getElementById('btn-sobre-exemplo')?.addEventListener('click', () => {
    dialogSobre?.close();
    if (tela === 'previa') return document.getElementById('btn-voltar')?.click();
    void iniciarExemplo(null);
  });
  document.getElementById('btn-fechar-sobre')?.addEventListener('click', () => dialogSobre?.close());
  dialogSobre?.addEventListener('click', (e) => {
    if (e.target === dialogSobre) dialogSobre.close();
  });

  document.getElementById('btn-cancelar-gravacao')?.addEventListener('click', () => cancelarGravacao());

  document.getElementById('btn-toggle-radio')?.addEventListener('click', async () => {
    await radioVhs97.alternar();
    const slot = document.getElementById('radio-wait-slot');
    if (slot) {
      slot.innerHTML = renderBotaoRadioEspera();
      document.getElementById('btn-toggle-radio')?.addEventListener('click', async () => {
        await radioVhs97.alternar();
        render();
      });
    } else {
      render();
    }
  });

  const abrirNovaFita = () => {
    limparRecursosPreviaAtual();
    rascunho = criarRascunhoLimpo();
    thumbVideoDataUrl = null;
    tela = 'nova-fita';
    render();
    void gerarMiniaturasEstilos();
  };

  document.getElementById('btn-nova-fita')?.addEventListener('click', abrirNovaFita);
  document.getElementById('btn-nova-fita-empty')?.addEventListener('click', abrirNovaFita);
  // Monta uma fita de demonstração com os vídeos de exemplo e uma trilha da Rebobina
  iniciarExemplo = async (btn: HTMLButtonElement | null) => {
    if (btn) btn.disabled = true;
    try {
      const nomes = ['praia', 'festa', 'estrada', 'fogos'];
      const arquivos = await Promise.all(
        nomes.map(async (n) => {
          const r = await fetch(`/exemplos/${n}.mp4`);
          if (!r.ok) throw new Error(`exemplo ${n} indisponível`);
          return new File([await r.blob()], `${n}.mp4`, { type: 'video/mp4', lastModified: Date.now() });
        })
      );
      abrirNovaFita();
      rascunho.titulo = 'Fita de exemplo';
      rascunho.exemplo = true;
      rascunho.estilo = 'PASSEIO';
      rascunho.videos = arquivos;
      rascunho.modoAudio = 'mixtape';
      rascunho.mixtapeId = MIXTAPE_FAIXAS[0].id;
      render();
      document.getElementById('btn-gerar')?.click();
    } catch (erro) {
      console.error(erro);
      if (btn) btn.disabled = false;
      mostrarErro('Não consegui abrir os vídeos de exemplo', 'Verifique a internet e tente de novo em instantes.', erro, 'abrindo o exemplo');
    }
  };
  document.getElementById('btn-exemplo')?.addEventListener('click', (e) => void iniciarExemplo(e.currentTarget as HTMLButtonElement));

  const voltarEstante = () => {
    pararPlayer();
    pararLoopTela();
    deckEstudio = null;
    pararRotacaoCuriosidades();
    radioVhs97.parar();
    tela = 'estante';
    render();
  };

  document.getElementById('btn-voltar')?.addEventListener('click', voltarEstante);
  // Voltar no topo: na nova fita vai para a estante; no vídeo pronto volta ao Estúdio.
  // (No Estúdio, quem cuida é o próprio Estúdio, perguntando antes de sair.)
  document.getElementById('btn-topo-voltar')?.addEventListener('click', () => {
    if (tela === 'nova-fita') return voltarEstante();
    if (tela === 'previa' && previaAtual) {
      if (previaAtual.statusRender) return; // gravando: não interrompe
      if (previaAtual.mp4TvUrl || previaAtual.mp4CelularUrl) {
        document.getElementById('btn-abandonar-fita')?.click();
      }
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-toggle-ficha]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-toggle-ficha');
      fichaAbertaId = fichaAbertaId === id ? null : id;
      render();
    });
  });

  // Estante: assistir e baixar de novo o MP4 guardado no aparelho
  const abrirGuardado = async (btn: HTMLElement) => {
    const id = btn.dataset.assistirFita ?? btn.dataset.baixarFita ?? '';
    const versao = (btn.dataset.versao ?? '16:9') as VersaoFita;
    const arquivo = await lerMp4(id, versao);
    if (!arquivo) {
      mostrarErro('Não achei o vídeo desta fita', 'Ele pode ter sido apagado pelo navegador para liberar espaço. As informações da fita continuam na estante.', undefined, 'abrindo fita guardada');
      return null;
    }
    return { url: URL.createObjectURL(arquivo), fita: estante.find((f) => f.id === id), versao };
  };
  document.querySelectorAll<HTMLButtonElement>('[data-assistir-fita]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const r = await abrirGuardado(btn);
      if (!r) return;
      const dlg = document.getElementById('dialog-assistir') as HTMLDialogElement | null;
      const v = document.getElementById('video-assistir') as HTMLVideoElement | null;
      if (!dlg || !v) return;
      v.src = r.url;
      v.classList.toggle('is-vertical', r.versao === '9:16');
      dlg.showModal();
      void v.play().catch(() => {});
      const fechar = () => {
        v.pause();
        v.removeAttribute('src');
        v.load();
        URL.revokeObjectURL(r.url);
        dlg.close();
      };
      document.getElementById('fechar-assistir')?.addEventListener('click', fechar, { once: true });
      dlg.addEventListener('cancel', fechar, { once: true });
    })
  );
  document.querySelectorAll<HTMLButtonElement>('[data-baixar-fita]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const r = await abrirGuardado(btn);
      if (!r) return;
      const a = document.createElement('a');
      const base = (r.fita?.titulo ?? 'fita').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'fita';
      a.href = r.url;
      a.download = `${base}${r.versao === '9:16' ? '-celular' : '-tv'}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(r.url), 60000);
    })
  );

  document.querySelectorAll<HTMLButtonElement>('[data-excluir-fita]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-excluir-fita');
      if (!id) return;
      const fita = estante.find((f) => f.id === id);
      const folha = document.getElementById('folha-excluir') as HTMLDialogElement | null;
      const texto = document.getElementById('folha-excluir-texto');
      if (!folha || !texto) return;
      texto.textContent = fita?.gravadas?.length
        ? `"${fita.titulo}" sai da estante e o vídeo guardado nela é apagado do aparelho. Os vídeos originais continuam onde estão.`
        : `"${fita?.titulo ?? ''}" sai da estante. Os vídeos originais continuam onde estão.`;
      const confirmar = document.getElementById('excluir-confirmar')!;
      const cancelar = document.getElementById('excluir-cancelar')!;
      const fechar = () => folha.close();
      cancelar.onclick = fechar;
      folha.onclick = (ev) => {
        if (ev.target === folha) fechar();
      };
      confirmar.onclick = () => {
        folha.close();
        void apagarMp4s(id);
        estante = estante.filter((f) => f.id !== id);
        salvarEstante(estante);
        if (fichaAbertaId === id) fichaAbertaId = null;
        render();
      };
      folha.showModal();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-editar-musica]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      editandoMusicaId = btn.getAttribute('data-editar-musica');
      render();
      if (editandoMusicaId) {
        const inp = document.getElementById(
          `input-editar-musica-${editandoMusicaId}`
        ) as HTMLInputElement | null;
        inp?.focus();
        inp?.select();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-salvar-musica]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-salvar-musica');
      if (!id) return;
      const inp = document.getElementById(
        `input-editar-musica-${id}`
      ) as HTMLInputElement | null;
      const novoNome = inp?.value.trim();
      if (novoNome) {
        estante = estante.map((f) =>
          f.id === id ? { ...f, nomeMusica: novoNome } : f
        );
        salvarEstante(estante);
      }
      editandoMusicaId = null;
      render();
    });
  });

  document.getElementById('input-titulo')?.addEventListener('input', (e) => {
    rascunho.titulo = (e.target as HTMLInputElement).value;
  });

  document.getElementById('input-videos')?.addEventListener('change', async (e) => {
    const escolhidos = Array.from((e.target as HTMLInputElement).files ?? []);
    // Cancelou a janela de escolha: mantém o que já estava escolhido
    if (escolhidos.length === 0) return;
    const unicos: File[] = [];
    const vistos = new Set<string>();

    for (const arquivo of escolhidos) {
      const chave = `${arquivo.name.toLowerCase()}_${arquivo.size}`;
      if (!vistos.has(chave)) {
        vistos.add(chave);
        unicos.push(arquivo);
      }
    }

    rascunho.videos = unicos.slice(0, LIMITE_VIDEOS);
    // A tela atualiza na hora; a miniatura vem depois, sem travar nada
    thumbVideoDataUrl = null;
    render();
    const primeiro = rascunho.videos[0];
    if (primeiro) {
      thumbVideoDataUrl = await capturarFrameDoVideo(primeiro);
      if (rascunho.videos[0] === primeiro) void gerarMiniaturasEstilos();
    }
  });

  document.querySelectorAll<HTMLButtonElement>('button[data-modo-audio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const modo = btn.getAttribute('data-modo-audio') as ModoAudio;
      if (modo) {
        rascunho.modoAudio = modo;
        render();
      }
    });
  });

  document.getElementById('input-musica')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0] ?? null;
    rascunho.musica = file;
    if (file) rascunho.modoAudio = 'arquivo';
    render();
  });

  document.getElementById('btn-gerar')?.addEventListener('click', async () => {
    if (rascunho.videos.length === 0) {
      mostrarErro('Faltam os vídeos', 'Escolha pelo menos 1 vídeo no Passo 1 para gravar a sua fita.', undefined, 'antes de montar');
      return;
    }

    if (rascunho.modoAudio === 'arquivo' && !rascunho.musica) {
      mostrarErro('Falta a música', 'Escolha uma música no Passo 2 ou toque em "Trilha da Rebobina" para usar uma das nossas.', undefined, 'antes de montar');
      return;
    }

    let etapa = 'começando';
    avisosDaMontagem = [];
    montagemCancelada = false;
    montando = true;
    iniciarRelogio();
    try {
      processando = true;
      render();

      let arquivoMusica = rascunho.musica;
      if (rascunho.modoAudio === 'mixtape' || !arquivoMusica) {
        const faixa =
          MIXTAPE_FAIXAS.find((f) => f.id === rascunho.mixtapeId) ??
          MIXTAPE_FAIXAS[0];
        arquivoMusica = await gerarArquivoMixtape(faixa);
      }

      const arquivosVideo = [...rascunho.videos];
      const formatoEscolhido = rascunho.formato;
      const estiloEscolhido = rascunho.estilo;
      const filtroEscolhido = rascunho.filtro;
      const carimboEscolhido = { ...rascunho.carimbo };
      const tituloEscolhido = rascunho.titulo.trim() || 'minha fita';

      const videoUrls = arquivosVideo.map((file) => URL.createObjectURL(file));
      const musicaUrl = URL.createObjectURL(arquivoMusica);

      const novaFita: FitaProjeto = {
        id: crypto.randomUUID(),
        titulo: tituloEscolhido,
        criadoEm: new Date()
          .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
          .replace('.', '')
          .toUpperCase(),
        formato: formatoEscolhido,
        estilo: estiloEscolhido,
        filtro: filtroEscolhido,
        carimbo: carimboEscolhido,
        quantidadeClipes: arquivosVideo.length,
        nomeMusica: limparNomeMusica(arquivoMusica.name),
        nomesArquivos: arquivosVideo.map((f) => f.name),
        corEtiqueta: CORES_FITA[estante.length % CORES_FITA.length],
      };

      previaAtual = {
        fita: novaFita,
        salvaNaEstante: false,
        arquivosVideo,
        arquivoMusica,
        clipesMetadata: [],
        picosSegundos: [],
        ritmo: null,
        duracaoMusica: 15,
        videoUrls,
        musicaUrl,
        segmentos: [],
        mp4TvUrl: null,
        mp4CelularUrl: null,
        progressoPct: 24,
        statusRender: 'Ouvindo a música e procurando as batidas...',
        inicioMusica: 0,
        duracaoAlvo: rascunho.exemplo ? 30 : 'inteira',
        duracaoMusicaInteira: 15,
        painel: 'estilo',
        analisandoMusica: false,
      };

      processando = false;
      tela = 'previa';
      render();
      iniciarRotacaoCuriosidades();

      // Data real de gravação (dos arquivos originais, antes de qualquer conversão)
      const dataReal = dataMaisAntiga(arquivosVideo);
      const nomePelasTags = nomeDaMusicaPelasTags(arquivoMusica);

      // Vídeos que este navegador não mostra (HEVC do iPhone no Chrome/Windows, AVI...)
      // são convertidos antes, senão a TV fica preta e só toca o som.
      etapa = 'lendo a música';
      const analiseMusica = analisarMusica(arquivoMusica);
      etapa = 'conferindo os vídeos';
      const deixados: string[] = [];
      for (let i = 0; i < arquivosVideo.length; i++) {
        if (await navegadorMostraVideo(videoUrls[i])) continue;
        const nome = arquivosVideo[i].name;
        if (ehIOS) {
          // Converter vídeo no iPhone estoura a memória: melhor seguir sem ele
          deixados.push(nome);
          URL.revokeObjectURL(videoUrls[i]);
          arquivosVideo.splice(i, 1);
          videoUrls.splice(i, 1);
          i--;
          continue;
        }
        const msg = (f: number) =>
          `Convertendo ${nome} para o navegador mostrar (${Math.round(f * 100)}%)...`;
        atualizarUiProgresso(30, msg(0));
        const convertido = await converterParaH264(arquivosVideo[i], i, (f) =>
          atualizarUiProgresso(30 + Math.round(f * 50), msg(f))
        );
        URL.revokeObjectURL(videoUrls[i]);
        arquivosVideo[i] = convertido;
        videoUrls[i] = URL.createObjectURL(convertido);
        if (i === 0) thumbVideoDataUrl = await capturarFrameDoVideo(convertido);
      }

      if (arquivosVideo.length === 0) {
        throw new ErroAmigavel(
          'Não consegui abrir esses vídeos',
          'Este navegador não conseguiu mostrar nenhum dos vídeos escolhidos. Tente outros vídeos, ou abra o Rebobina num computador.'
        );
      }
      if (deixados.length) avisosDaMontagem.push(`${deixados.length} vídeo(s) ficaram de fora porque este aparelho não conseguiu abrir: ${deixados.join(', ')}.`);
      if (montagemCancelada) return;
      etapa = 'lendo a duração dos vídeos';
      const [clipesMetadata, analise] = await Promise.all([
        lerDuracaoVideos(arquivosVideo, videoUrls),
        analiseMusica,
      ]);

      const p = previaAtual!;

      // Assiste os vídeos em miniatura para escolher os melhores momentos
      etapa = 'escolhendo os melhores momentos';
      for (let i = 0; i < clipesMetadata.length; i++) {
        atualizarUiProgresso(
          82 + Math.round((i / clipesMetadata.length) * 12),
          `Assistindo seus vídeos para escolher os melhores momentos (${i + 1} de ${clipesMetadata.length})...`
        );
        if (montagemCancelada) return;
        clipesMetadata[i].takes = await analisarTakes(arquivosVideo[i], clipesMetadata[i].duracao);
      }

      if (montagemCancelada) return;
      const quando = await dataReal;
      if (quando && p.fita.carimbo && p.fita.carimbo.dataLugarTexto === dataLugarRetroPadrao()) {
        p.fita.carimbo.dataLugarTexto = formatarDataFita(quando);
      }
      const nomeTags = await nomePelasTags;
      if (nomeTags) p.fita.nomeMusica = nomeTags;

      p.clipesMetadata = clipesMetadata;
      p.picosSegundos = analise.picosSegundos;
      p.ritmo = analise.ritmo;
      p.duracaoMusicaInteira = analise.duracaoSegundos;
      // Formato pelo jeito que a maioria dos vídeos foi filmada
      const emPe = clipesMetadata.filter((c) => c.vertical).length;
      p.fita.formato = emPe > clipesMetadata.length / 2 ? '9:16' : '16:9';
      recalcularPlano();

      // Sempre vai para o Estúdio (AVI e outros formatos já foram convertidos acima)
      previaAtual!.progressoPct = 96;
      previaAtual!.statusRender = 'Alinhando cabeçote de leitura...';
      render();
      await new Promise((r) => setTimeout(r, 400));
      pararRotacaoCuriosidades();
      radioVhs97.parar();
      montando = false;
      if (previaAtual) {
        previaAtual.statusRender = '';
        previaAtual.progressoPct = 100;
        render();
      }
    } catch (erro) {
      if (montagemCancelada) return;
      montando = false;
      console.error(erro);
      processando = false;
      pararRotacaoCuriosidades();
      radioVhs97.parar();
      // Volta para a tela de escolher os vídeos, com tudo que já estava selecionado
      previaAtual = null;
      tela = 'nova-fita';
      render();
      if (erro instanceof ErroAmigavel) mostrarErro(erro.titulo, erro.message, erro, etapa);
      else
        mostrarErro(
          'Não consegui montar a fita',
          'Algo deu errado ao preparar a música ou os vídeos. Tente com menos vídeos ou vídeos mais curtos. Se continuar, copie os detalhes e me mande.',
          erro,
          etapa
        );
    }
  });

  if (tela === 'previa') {
    document.getElementById('btn-abandonar-fita')?.addEventListener('click', () => {
      // Volta ao Estúdio para ajustar mais e gravar de novo
      pararPlayer();
      if (!previaAtual) return;
      if (previaAtual.mp4TvUrl) URL.revokeObjectURL(previaAtual.mp4TvUrl);
      if (previaAtual.mp4CelularUrl) URL.revokeObjectURL(previaAtual.mp4CelularUrl);
      previaAtual.mp4TvUrl = null;
      previaAtual.mp4CelularUrl = null;
      render();
    });

    document.getElementById('btn-guardar-estante')?.addEventListener('click', (e) => {
      if (!previaAtual) return;
      garantirFitaNaEstante(previaAtual.fita);
      previaAtual.salvaNaEstante = true;
      const btn = e.currentTarget as HTMLElement;
      if (document.getElementById('painel-estudio')) {
        // No Estúdio: guarda e continua editando
        btn.textContent = 'Guardada na estante ✓';
        return;
      }
      // Vídeo pronto: guarda (com o MP4) e vai para a estante
      btn.textContent = 'Guardando...';
      void guardarFitaComVideos().then(() => {
        pararPlayer();
        tela = 'estante';
        render();
      });
    });

    document.querySelectorAll('[data-baixar-mp4]').forEach((el) => {
      el.addEventListener('click', () => {
        if (!previaAtual) return;
        void guardarFitaComVideos().then(() => {
          const g = document.getElementById('btn-guardar-estante');
          if (g) g.textContent = 'Ver na estante →';
        });
        const rotulo = el.lastChild;
        if (rotulo && rotulo.nodeType === Node.TEXT_NODE) rotulo.textContent = ' Baixado ✓';
      });
    });

    iniciarControlesPrevia();
  }
}

/** Relógio da etapa atual (montar ou gravar), para estimar quanto falta. */
let relogio: { t0: number; pct0: number; estimativa: number | null } | null = null;

function iniciarRelogio() {
  relogio = { t0: performance.now(), pct0: 0, estimativa: null };
}

function textoTempoRestante(): string {
  const r = relogio?.estimativa;
  if (r == null) return 'Calculando quanto tempo falta...';
  if (r < 50) return 'Falta menos de 1 minuto';
  const min = Math.round(r / 60);
  return min <= 1 ? 'Falta cerca de 1 minuto' : `Faltam cerca de ${min} minutos`;
}

function atualizarUiProgresso(pct: number, msg: string) {
  if (!previaAtual) return;
  previaAtual.progressoPct = pct;
  previaAtual.statusRender = msg;
  // Estimativa pela velocidade real deste aparelho (suavizada para não pular)
  if (relogio) {
    const passou = (performance.now() - relogio.t0) / 1000;
    const andou = pct - relogio.pct0;
    if (passou > 5 && andou >= 4 && pct < 100) {
      const falta = ((100 - pct) * passou) / andou;
      relogio.estimativa = relogio.estimativa == null ? falta : relogio.estimativa * 0.8 + falta * 0.2;
    }
    const eta = document.getElementById('render-eta');
    if (eta) eta.textContent = textoTempoRestante();
  }

  const txt = document.getElementById('render-status-text');
  const pctEl = document.getElementById('render-pct-text');
  const fill = document.getElementById('render-progress-fill');
  const animSlot = document.getElementById('vhs-anim-slot');
  if (txt && pctEl && fill) {
    txt.textContent = msg;
    pctEl.textContent = `${pct}%`;
    fill.style.width = `${pct}%`;
    if (animSlot) {
      animSlot.innerHTML = renderFitaVhsAnimadaSvg(pct);
    }
  } else {
    render();
  }
}

/** A montagem em curso foi cancelada pela pessoa (ela verifica isso entre as etapas). */
let montagemCancelada = false;

/** Cada gravação tem um número; cancelar troca o número e a gravação em curso é descartada. */
let gravacaoAtual = 0;
class GravacaoCancelada extends Error {}

function cancelarGravacao() {
  if (!previaAtual) return;
  if (montando) {
    // Ainda montando: volta para escolher vídeos e música, com tudo selecionado
    montagemCancelada = true;
    montando = false;
    processando = false;
    pararRotacaoCuriosidades();
    radioVhs97.parar();
    previaAtual = null;
    tela = 'nova-fita';
    render();
    return;
  }
  gravacaoAtual += 1;
  pararRotacaoCuriosidades();
  radioVhs97.parar();
  previaAtual.statusRender = '';
  previaAtual.progressoPct = 0;
  estudioSujo = true;
  render();
  perguntarDepoisDeParar();
}

/** Depois de parar a gravação: continuar ajustando ou desistir desta fita. */
function perguntarDepoisDeParar() {
  document.getElementById('folha-parou')?.remove();
  const folha = document.createElement('dialog');
  folha.id = 'folha-parou';
  folha.className = 'est-folha est-folha-pequena';
  folha.innerHTML = `
    <h2>Gravação parada</h2>
    <p>Quer continuar ajustando esta fita ou desistir dela?</p>
    <div class="est-folha-botoes">
      <button type="button" class="est-btn-claro parou-estudio">Voltar ao estúdio</button>
      <button type="button" class="est-btn-contorno parou-descartar">Descartar esta fita</button>
    </div>`;
  document.body.appendChild(folha);
  folha.querySelector<HTMLButtonElement>('.parou-estudio')!.onclick = () => folha.close();
  folha.querySelector<HTMLButtonElement>('.parou-descartar')!.onclick = () => {
    folha.close();
    sairDoEstudio(true);
  };
  folha.addEventListener('close', () => folha.remove());
  folha.showModal();
}

async function iniciarRenderizacaoMp4() {
  if (!previaAtual) return;
  pararPlayer();
  pararLoopTela();
  deckEstudio = null;

  const isAmbos = previaAtual.fita.formato === 'AMBOS';
  previaAtual.progressoPct = 5;
  previaAtual.statusRender = 'Aquecendo cabeçote de gravação...';
  gravacaoAtual += 1;
  iniciarRelogio();
  const minhaGravacao = gravacaoAtual;
  const cancelada = () => minhaGravacao !== gravacaoAtual;
  render();
  iniciarRotacaoCuriosidades();

  const formatos: FormatoSaida[] = isAmbos
    ? ['16:9', '9:16']
    : [previaAtual.fita.formato === '9:16' ? '9:16' : '16:9'];

  try {
    let gravouRapido = false;
    if (await webCodecsDisponivel()) {
      try {
        const urls = await gravarComWebCodecs({
          arquivosVideo: previaAtual.arquivosVideo,
          arquivoMusica: previaAtual.arquivoMusica,
          segmentos: previaAtual.segmentos,
          formatos,
          filtro: previaAtual.fita.filtro,
          titulo: previaAtual.fita.titulo,
          carimbo: previaAtual.fita.carimbo,
          inicioMusica: previaAtual.inicioMusica,
          onProgresso: (pct, msg) => {
            if (cancelada()) throw new GravacaoCancelada();
            atualizarUiProgresso(pct, msg);
          },
        });
        if (cancelada()) return;
        if (urls['16:9']) previaAtual.mp4TvUrl = urls['16:9'];
        if (urls['9:16']) previaAtual.mp4CelularUrl = urls['9:16'];
        versaoFinal = previaAtual.fita.formato === '9:16' ? '9:16' : '16:9';
        gravouRapido = true;
      } catch (erroRapido) {
        if (cancelada() || erroRapido instanceof GravacaoCancelada) return;
        // No celular, o modo compatível (FFmpeg) é pesado demais: melhor mostrar o erro
        if (ehCelular) throw erroRapido;
        console.warn('[Rebobina] Gravação rápida falhou, usando o modo compatível.', erroRapido);
      }
    } else if (ehIOS) {
      throw new ErroAmigavel(
        'Atualize o iPhone para gravar',
        'Este iPhone ainda não tem o gravador de vídeo que o Rebobina usa (chegou no iOS 16.4). Atualize o iOS ou grave a fita num computador.'
      );
    }

    if (!gravouRapido) {
      if (isAmbos) {
        const urlTv = await renderizarVideoclipe({
          arquivosVideo: previaAtual.arquivosVideo,
          arquivoMusica: previaAtual.arquivoMusica,
          segmentos: previaAtual.segmentos,
          formato: '16:9',
          filtro: previaAtual.fita.filtro,
          titulo: previaAtual.fita.titulo,
          carimbo: previaAtual.fita.carimbo,
          inicioMusica: previaAtual.inicioMusica,
          onProgresso: (pct, msg) => {
            if (!cancelada()) atualizarUiProgresso(Math.round(pct * 0.5), `[TV 16:9] ${msg}`);
          },
        });
        if (cancelada()) return;
        previaAtual.mp4TvUrl = urlTv;

        const urlCel = await renderizarVideoclipe({
          arquivosVideo: previaAtual.arquivosVideo,
          arquivoMusica: previaAtual.arquivoMusica,
          segmentos: previaAtual.segmentos,
          formato: '9:16',
          filtro: previaAtual.fita.filtro,
          titulo: previaAtual.fita.titulo,
          carimbo: previaAtual.fita.carimbo,
          inicioMusica: previaAtual.inicioMusica,
          onProgresso: (pct, msg) => {
            if (!cancelada()) atualizarUiProgresso(50 + Math.round(pct * 0.5), `[Celular 9:16] ${msg}`);
          },
        });
        if (cancelada()) return;
        previaAtual.mp4CelularUrl = urlCel;
      } else {
        const formatoUnico = previaAtual.fita.formato === '9:16' ? '9:16' : '16:9';
        const urlFinal = await renderizarVideoclipe({
          arquivosVideo: previaAtual.arquivosVideo,
          arquivoMusica: previaAtual.arquivoMusica,
          segmentos: previaAtual.segmentos,
          formato: formatoUnico,
          filtro: previaAtual.fita.filtro,
          titulo: previaAtual.fita.titulo,
          carimbo: previaAtual.fita.carimbo,
          inicioMusica: previaAtual.inicioMusica,
          onProgresso: (pct, msg) => {
            if (!cancelada()) atualizarUiProgresso(pct, msg);
          },
        });
        if (cancelada()) return;
        if (formatoUnico === '9:16') {
          previaAtual.mp4CelularUrl = urlFinal;
        } else {
          previaAtual.mp4TvUrl = urlFinal;
        }
      }
    }

    if (cancelada()) return;
    pararRotacaoCuriosidades();
    radioVhs97.parar();
    previaAtual.statusRender = '';
    previaAtual.progressoPct = 100;
    render();
  } catch (erro) {
    if (cancelada() || erro instanceof GravacaoCancelada) return;
    console.error(erro);
    pararRotacaoCuriosidades();
    radioVhs97.parar();
    if (previaAtual) {
      previaAtual.statusRender = '';
      previaAtual.progressoPct = 0;
    }
    render();
    if (erro instanceof ErroAmigavel) {
      mostrarErro(erro.titulo, erro.message, erro, 'gravando a fita');
      return;
    }
    mostrarErro(
      'Não consegui gravar a fita',
      'A gravação parou no meio. Tente gravar só a versão TV ou só a Celular, ou escolha um trecho menor da música. Se continuar, copie os detalhes e me mande.',
      erro,
      'gravando a fita'
    );
  }
}

/**
 * Mostra um erro em português, com os detalhes técnicos escondidos
 * e um botão para copiar e mandar para quem criou o app.
 */
function mostrarErro(titulo: string, texto: string, erro?: unknown, etapa = '') {
  const tecnico = [
    `Etapa: ${etapa || '-'}`,
    `Erro: ${erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro ?? '-')}`,
    `Aparelho: ${descreverAparelho()}`,
    `Rebobina 1.1 · ${new Date().toISOString()}`,
  ].join('\n');
  document.getElementById('folha-erro')?.remove();
  const folha = document.createElement('dialog');
  folha.id = 'folha-erro';
  folha.className = 'est-folha est-folha-pequena';
  // Aviso simples (sem erro técnico): só o texto e um botão
  if (erro === undefined) {
    folha.innerHTML = `
      <h2>${escapeHtml(titulo)}</h2>
      <p>${escapeHtml(texto)}</p>
      <div class="est-folha-botoes"><button type="button" class="est-btn-claro erro-fechar">Entendi</button></div>`;
    document.body.appendChild(folha);
    folha.querySelector<HTMLButtonElement>('.erro-fechar')!.onclick = () => folha.close();
    folha.addEventListener('close', () => folha.remove());
    folha.showModal();
    return;
  }
  folha.innerHTML = `
    <h2>${escapeHtml(titulo)}</h2>
    <p>${escapeHtml(texto)}</p>
    <details class="erro-detalhes"><summary>Detalhes técnicos</summary><pre>${escapeHtml(tecnico)}</pre></details>
    <div class="est-folha-botoes">
      <button type="button" class="est-btn-claro erro-copiar">Copiar detalhes</button>
      <a class="est-btn-contorno erro-email" href="${linkContato(`Rebobina: erro (${etapa || 'sem etapa'})`, `Oi! Deu este erro no Rebobina:\n\n${tecnico}\n\nO que eu estava fazendo:\n`)}">${ICONES_EST.carta} Mandar por e-mail</a>
      <button type="button" class="est-link erro-fechar">Fechar</button>
    </div>`;
  document.body.appendChild(folha);
  const copiar = folha.querySelector<HTMLButtonElement>('.erro-copiar')!;
  copiar.onclick = async () => {
    try {
      await navigator.clipboard.writeText(tecnico);
      copiar.textContent = 'Copiado!';
    } catch {
      (folha.querySelector('details') as HTMLDetailsElement).open = true;
      copiar.textContent = 'Selecione e copie o texto acima';
    }
  };
  folha.querySelector<HTMLButtonElement>('.erro-fechar')!.onclick = () => folha.close();
  folha.addEventListener('close', () => folha.remove());
  folha.showModal();
}

/** Testa se o navegador consegue mostrar a imagem do vídeo (não só tocar o som). */
function navegadorMostraVideo(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    let feito = false;
    const fim = (ok: boolean) => {
      if (feito) return;
      feito = true;
      v.removeAttribute('src');
      v.load();
      resolve(ok);
    };
    v.onloadeddata = () => fim(v.videoWidth > 0 && v.videoHeight > 0);
    // No Safari (e em todo navegador do iPhone) o vídeo só carrega dados quando a pessoa dá play,
    // então ter as dimensões já basta: ele mostra HEVC, HDR e MOV nativamente.
    if (ehSafari) v.onloadedmetadata = () => v.videoWidth > 0 && fim(true);
    v.onerror = () => fim(false);
    // Sem imagem em 6 s: trata como não suportado (sem metadados de vídeo é sinal claro)
    setTimeout(() => fim(v.videoWidth > 0 && v.readyState >= 2), 6000);
    v.src = url;
  });
}

async function lerDuracaoVideos(files: File[], urls: string[]): Promise<ClipeEntrada[]> {
  return Promise.all(
    files.map(
      (file, indice) =>
        new Promise<ClipeEntrada>((resolve) => {
          const tempVideo = document.createElement('video');
          tempVideo.preload = 'metadata';
          tempVideo.src = urls[indice];
          tempVideo.onloadedmetadata = () => {
            resolve({
              indice,
              nome: file.name,
              duracao: Number.isFinite(tempVideo.duration) && tempVideo.duration > 0 ? tempVideo.duration : 6,
              vertical: tempVideo.videoHeight > tempVideo.videoWidth,
            });
          };
          tempVideo.onerror = () => resolve({ indice, nome: file.name, duracao: 6 });
          // Nunca fica esperando para sempre
          setTimeout(() => resolve({ indice, nome: file.name, duracao: 6 }), 10000);
        })
    )
  );
}

let rafId: number | null = null;

function pararPlayer() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  const audio = document.getElementById('player-audio') as HTMLAudioElement | null;
  const finalVid = document.getElementById('player-final') as HTMLVideoElement | null;
  const stageVids = document.querySelectorAll<HTMLVideoElement>('video[data-deck]');
  audio?.pause();
  finalVid?.pause();
  stageVids.forEach((v) => v.pause());
}

function aplicarVolumeNosElementos(media: HTMLMediaElement | null) {
  if (!media) return;
  media.muted = mudoAtivo;
  media.volume = mudoAtivo ? 0 : volumeAtual;
}

function iniciarControlesPrevia() {
  if (!previaAtual) return;
  if (document.getElementById('player-final')) iniciarTelaFinal();
  else if (document.getElementById('player-stage-video')) iniciarEstudio();
}

/** Botão de som + barra de volume (Estúdio e vídeo pronto). */
function ligarVolume(media: HTMLMediaElement) {
  const btn = document.getElementById('btn-mute');
  const barra = document.getElementById('input-volume') as HTMLInputElement | null;
  aplicarVolumeNosElementos(media);
  const atualizar = () => {
    const mudo = mudoAtivo || volumeAtual === 0;
    if (btn) {
      btn.innerHTML = mudo ? ICONES_EST.mudo : ICONES_EST.som;
      btn.setAttribute('aria-label', mudo ? 'Ligar o som' : 'Tirar o som');
    }
    if (barra) {
      barra.value = String(mudo ? 0 : volumeAtual);
      barra.style.setProperty('--nivel', `${(mudo ? 0 : volumeAtual) * 100}%`);
    }
  };
  btn?.addEventListener('click', () => {
    mudoAtivo = !mudoAtivo;
    if (!mudoAtivo && volumeAtual === 0) volumeAtual = 0.7;
    aplicarVolumeNosElementos(media);
    atualizar();
  });
  barra?.addEventListener('input', () => {
    volumeAtual = parseFloat(barra.value);
    mudoAtivo = volumeAtual === 0;
    aplicarVolumeNosElementos(media);
    atualizar();
  });
  atualizar();
}

function iniciarTelaFinal() {
  const p = previaAtual;
  const video = document.getElementById('player-final') as HTMLVideoElement | null;
  const btnPlay = document.getElementById('btn-play');
  if (!p || !video || !btnPlay) return;
  ligarVolume(video);

  // O vídeo abre no escuro (fade); parado, mostra um quadro de 1,5 s como capa
  let mostrandoCapa = true;
  video.addEventListener('loadedmetadata', () => {
    if (video.paused && video.currentTime === 0) video.currentTime = Math.min(1.5, (video.duration || 2) / 2);
  });
  const icone = () => {
    btnPlay.innerHTML = video.paused ? ICONES_EST.play : ICONES_EST.pause;
    btnPlay.setAttribute('aria-label', video.paused ? 'Tocar' : 'Pausar');
    document.getElementById('est-toque')?.classList.toggle('is-hidden', !video.paused || !mostrandoCapa);
  };
  const tocar = () => {
    if (video.paused) {
      if (mostrandoCapa) {
        mostrandoCapa = false;
        video.currentTime = 0;
      }
      radioVhs97.parar();
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };
  btnPlay.addEventListener('click', tocar);
  document.getElementById('est-toque')?.addEventListener('click', tocar);
  video.addEventListener('play', icone);
  video.addEventListener('pause', icone);
  video.addEventListener('ended', icone);
  const ir = (t: number) => {
    mostrandoCapa = false;
    video.currentTime = Math.max(0, Math.min((video.duration || 0) - 0.05, t));
  };
  document.getElementById('btn-rebobinar')?.addEventListener('click', () => ir(video.currentTime - 5));
  document.getElementById('btn-avancar')?.addEventListener('click', () => ir(video.currentTime + 5));

  const barra = document.getElementById('tv-scrubber');
  if (barra) {
    const posicionar = (x: number) => {
      const r = barra.getBoundingClientRect();
      ir(((x - r.left) / r.width) * (video.duration || 0));
    };
    let arrastando = false;
    barra.addEventListener('pointerdown', (e) => {
      arrastando = true;
      barra.setPointerCapture(e.pointerId);
      posicionar(e.clientX);
    });
    barra.addEventListener('pointermove', (e) => arrastando && posicionar(e.clientX));
    barra.addEventListener('pointerup', () => (arrastando = false));
    barra.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') ir(video.currentTime - 5);
      if (e.key === 'ArrowRight') ir(video.currentTime + 5);
    });
  }
  video.addEventListener('timeupdate', () => {
    const dur = video.duration || p.duracaoMusica;
    const t = mostrandoCapa ? 0 : video.currentTime;
    const pct = dur ? Math.min(100, (t / dur) * 100) : 0;
    const fill = document.getElementById('tv-scrubber-fill');
    const knob = document.getElementById('est-barra-botao');
    if (fill) fill.style.width = `${pct}%`;
    if (knob) knob.style.left = `${pct}%`;
    barra?.setAttribute('aria-valuenow', String(Math.round(pct)));
    const tEl = document.getElementById('est-tempo');
    if (tEl) tEl.textContent = formatarMinSeg(t);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-final-versao]').forEach((b) =>
    b.addEventListener('click', () => {
      versaoFinal = b.dataset.finalVersao as '16:9' | '9:16';
      render();
    })
  );

  // Prepara os arquivos antes do toque: o Safari só abre o menu de compartilhar
  // logo depois do toque, sem nenhuma espera no meio.
  const arquivosProntos: Partial<Record<'16:9' | '9:16', File>> = {};
  const nomeArquivo = `${(p.fita.titulo || 'minha fita').replace(/[^\p{L}\p{N} ]+/gu, '').trim() || 'fita'}.mp4`;
  (['16:9', '9:16'] as const).forEach(async (f) => {
    const url = f === '9:16' ? p.mp4CelularUrl : p.mp4TvUrl;
    if (!url) return;
    try {
      arquivosProntos[f] = new File([await (await fetch(url)).blob()], nomeArquivo, { type: 'video/mp4' });
    } catch {
      /* tenta de novo no toque */
    }
  });
  document.getElementById('btn-enviar-mp4')?.addEventListener('click', async () => {
    const temCelular = Boolean(p.mp4CelularUrl);
    const versao: '16:9' | '9:16' = ehCelular && temCelular ? '9:16' : versaoFinal;
    const url = versao === '9:16' ? p.mp4CelularUrl : p.mp4TvUrl;
    if (!url) return;
    try {
      const arquivo =
        arquivosProntos[versao] ?? new File([await (await fetch(url)).blob()], nomeArquivo, { type: 'video/mp4' });
      if (navigator.canShare && !navigator.canShare({ files: [arquivo] })) {
        mostrarErro('Este navegador não envia vídeos direto', 'Use o botão Baixar e depois envie pela galeria do celular.', undefined, 'compartilhando');
        return;
      }
      await navigator.share({ files: [arquivo], title: p.fita.titulo });
      void guardarFitaComVideos();
    } catch (erro) {
      if ((erro as DOMException)?.name !== 'AbortError') {
        console.warn(erro);
        mostrarErro('Não consegui abrir o compartilhar', 'Use o botão Baixar e depois envie pela galeria do celular.', erro, 'compartilhando');
      }
    }
  });
  icone();
}

/** Sai do Estúdio: volta para trocar vídeos/música (mantendo o que foi escolhido) ou descarta tudo. */
function sairDoEstudio(descartar: boolean) {
  pararPlayer();
  pararLoopTela();
  deckEstudio = null;
  limparRecursosPreviaAtual();
  if (descartar) {
    rascunho = criarRascunhoLimpo();
    thumbVideoDataUrl = null;
    tela = 'estante';
  } else {
    tela = 'nova-fita';
  }
  render();
}

function iniciarEstudio() {
  const p = previaAtual;
  if (!p) return;
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const audio = $<HTMLAudioElement>('player-audio');
  const vA = $<HTMLVideoElement>('player-stage-video');
  const vB = $<HTMLVideoElement>('player-stage-video-b');
  const canvas = $<HTMLCanvasElement>('player-stage-canvas');
  const btnPlay = $<HTMLButtonElement>('btn-play');
  if (!audio || !vA || !vB || !btnPlay) return;

  aplicarVolumeNosElementos(audio);
  deckEstudio = new DeckDuplo([vA, vB], p.videoUrls, p.segmentos, p.fita.carimbo);
  const deck = deckEstudio;

  pararLoopTela();
  if (canvas) {
    const vertical = p.fita.formato === '9:16';
    motorPrevia = MotorCor.criar(vertical ? 540 : 960, vertical ? 960 : 540, canvas);
    if (!motorPrevia) canvas.remove();
  }

  // Plano B: se o shader devolver tela preta com o vídeo tendo imagem, mostra o vídeo direto
  const sonda = document.createElement('canvas');
  sonda.width = 8;
  sonda.height = 8;
  const sondaCtx = sonda.getContext('2d', { willReadFrequently: true });
  const videoTemImagem = (v: HTMLVideoElement) => {
    if (!sondaCtx || v.readyState < 2) return false;
    try {
      sondaCtx.drawImage(v, 0, 0, 8, 8);
      const d = sondaCtx.getImageData(0, 0, 8, 8).data;
      let soma = 0;
      for (let i = 0; i < d.length; i += 4) soma += d[i] + d[i + 1] + d[i + 2];
      return soma / (d.length / 4) / 3 > 10;
    } catch {
      return false;
    }
  };
  let quadros = 0;
  let suspeitas = 0;
  const desligarShader = () => {
    console.warn('[Rebobina] Prévia com shader ficou preta neste navegador; mostrando o vídeo direto.');
    motorPrevia?.destruir();
    motorPrevia = null;
    canvas?.remove();
  };

  const tempo = () => Math.max(0, audio.currentTime - p.inicioMusica);
  const irPara = (t: number) => {
    audio.currentTime = p.inicioMusica + Math.max(0, Math.min(p.duracaoMusica - 0.05, t));
    deck.reiniciar();
    estudioSujo = true;
  };
  const iconePlay = (tocando: boolean) => {
    btnPlay.innerHTML = tocando ? ICONES_EST.pause : ICONES_EST.play;
    btnPlay.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
  };
  irPara(0);

  // ---- Visor do videocassete: mesma letra e mesma posição do vídeo gravado
  let assinaturaOsd = '';
  const desenharOsdEstudio = (t: number, tocando: boolean, dur: number) => {
    const cv = $<HTMLCanvasElement>('osd-canvas');
    if (!cv) return;
    const vertical = p.fita.formato === '9:16';
    const W = vertical ? 540 : 960;
    const H = vertical ? 960 : 540;
    const c = p.fita.carimbo;
    const status = tocando ? c?.statusTexto || 'PLAY' : t >= dur - 0.05 ? 'STOP' : 'PAUSE';
    const quadro = Math.floor(t * 30);
    const assinatura = `${W}|${quadro}|${status}|${p.fita.titulo}|${c?.ativo}|${c?.visorDiscreto}|${c?.mostrarAbertura}|${c?.dataLugarTexto}|${c?.modoFita}|${c?.janela}|${c?.janela43}|${c?.assinatura}|${t > dur - 3.4 ? 'fim' : ''}`;
    if (assinatura === assinaturaOsd) return;
    assinaturaOsd = assinatura;
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    // Parado no começo, a abertura fica na tela para você ver como vai ficar
    const tOsd = !tocando && t < 0.05 ? 0.5 : t;
    desenharCarimbo(g, W, H, vertical ? '9:16' : '16:9', tOsd, quadro, p.fita.titulo, c ? { ...c, statusTexto: status } : c, dur);
  };

  // ---- Loop de tela: desenha a TV e atualiza visor, barra e som
  let ultima = '';
  let estavaTocando = false;
  const loop = () => {
    if (!vA.isConnected) return;
    const dur = p.duracaoMusica;
    let t = tempo();
    if (!audio.paused && t >= dur - 0.02) {
      audio.pause();
      iconePlay(false);
      t = dur;
    }
    const tocando = !audio.paused;
    const estado = deck.atualizar(Math.min(t, dur - 0.01), tocando);
    if (tocando !== estavaTocando) {
      estavaTocando = tocando;
      estudioSujo = true;
    }
    const c = p.fita.carimbo;

    if (!mudoAtivo && (c?.fadeInicioFim ?? true)) {
      const resta = dur - t;
      audio.volume = resta < 1.5 ? Math.max(0, volumeAtual * (resta / 1.5)) : volumeAtual;
    }

    const preset = PRESETS[p.fita.filtro] ?? PRESETS.LIMPO;
    if (motorPrevia && canvas?.isConnected) {
      const atual = estado.atual;
      const assinatura = `${t.toFixed(3)}|${atual?.currentTime.toFixed(3)}|${atual?.currentSrc}|${estado.pesoAnterior.toFixed(2)}`;
      if (atual && atual.readyState >= 2 && (assinatura !== ultima || estudioSujo)) {
        ultima = assinatura;
        estudioSujo = false;
        // Parada no começo, a TV mostra a primeira cena (o fade do escuro só roda tocando)
        const fade = !tocando && t < 0.05 ? 1 : calcularFade(t, dur, p.segmentos, c);
        motorPrevia.desenhar(atual, preset, {
          tempo: t,
          desgaste: fatorDesgaste(preset, c?.modoFita),
          fade,
          ...efeitosDoQuadro(t, p.segmentos, c),
          transicao: estado.anterior ? { fonte: estado.anterior, peso: estado.pesoAnterior } : undefined,
        });
        quadros++;
        if (fade > 0.9 && quadros % 20 === 0) {
          suspeitas = motorPrevia.quadroEscuro() && videoTemImagem(atual) ? suspeitas + 1 : 0;
          if (suspeitas >= 3) desligarShader();
        }
      }
    } else {
      [vA, vB].forEach((v) => {
        v.style.filter = FILTROS_INFO[p.fita.filtro]?.cssFiltro ?? 'none';
        v.style.zIndex = v === estado.atual ? '3' : '2';
        v.style.opacity = v === estado.atual ? String(1 - estado.pesoAnterior * 0.999) : v === estado.anterior ? '1' : '0';
      });
    }

    const pct = dur > 0 ? Math.min(100, (t / dur) * 100) : 0;
    const fill = $('tv-scrubber-fill');
    const knob = $('est-barra-botao');
    if (fill) fill.style.width = `${pct}%`;
    if (knob) knob.style.left = `${pct}%`;
    $('tv-scrubber')?.setAttribute('aria-valuenow', String(Math.round(pct)));
    const tEl = $('est-tempo');
    if (tEl) tEl.textContent = formatarMinSeg(t);
    desenharOsdEstudio(t, tocando, dur);
    $('est-toque')?.classList.toggle('is-hidden', tocando || t > 0.05);

    loopTelaId = requestAnimationFrame(loop);
  };
  loopTelaId = requestAnimationFrame(loop);

  // ---- Transporte
  btnPlay.addEventListener('click', () => {
    if (audio.paused) {
      if (tempo() >= p.duracaoMusica - 0.1) irPara(0);
      radioVhs97.parar();
      audio.play().catch(() => {});
      iconePlay(true);
    } else {
      audio.pause();
      iconePlay(false);
    }
  });
  $('est-toque')?.addEventListener('click', () => btnPlay.click());
  $('btn-rebobinar')?.addEventListener('click', () => irPara(tempo() - 5));

  // ---- Sair / voltar
  const folhaSair = $<HTMLDialogElement>('folha-sair');
  $('btn-topo-voltar')?.addEventListener('click', () => {
    audio.pause();
    iconePlay(false);
    folhaSair?.showModal();
  });
  $('sair-cancelar')?.addEventListener('click', () => folhaSair?.close());
  $('sair-trocar')?.addEventListener('click', () => {
    folhaSair?.close();
    sairDoEstudio(false);
  });
  $('sair-descartar')?.addEventListener('click', () => {
    folhaSair?.close();
    sairDoEstudio(true);
  });

  // ---- Restaurar ajustes
  $('btn-est-restaurar')?.addEventListener('click', () => {
    const padrao = criarRascunhoLimpo();
    p.fita.filtro = padrao.filtro;
    p.fita.estilo = padrao.estilo;
    p.fita.carimbo = { ...padrao.carimbo, dataLugarTexto: p.fita.carimbo?.dataLugarTexto ?? padrao.carimbo.dataLugarTexto };
    p.duracaoAlvo = 'inteira';
    deckEstudio = null;
    recalcularPlano();
    render();
  });

  // ---- Formato da tela (TV / Celular), ao vivo
  document.querySelectorAll<HTMLButtonElement>('[data-est-formato]').forEach((b) =>
    b.addEventListener('click', () => {
      const f = b.dataset.estFormato as '16:9' | '9:16';
      p.fita.formato = f;
      const vert = f === '9:16';
      document.querySelector('.est-tv')?.classList.toggle('is-vertical', vert);
      document.querySelector('.est-tela')?.classList.toggle('is-vertical', vert);
      document.querySelectorAll<HTMLButtonElement>('[data-est-formato]').forEach((x) => {
        const sel = x === b;
        x.classList.toggle('is-sel', sel);
        x.setAttribute('aria-checked', String(sel));
      });
      motorPrevia?.redimensionar(vert ? 540 : 960, vert ? 960 : 540);
      estudioSujo = true;
    })
  );
  $('btn-avancar')?.addEventListener('click', () => irPara(tempo() + 5));
  ligarVolume(audio);
  $('btn-inicio')?.addEventListener('click', () => irPara(0));
  const ligarRapidos = () => {
    const c = p.fita.carimbo!;
    const caixa = document.querySelector('.est-rapidos');
    const redesenhar = () => {
      if (caixa) caixa.outerHTML = renderRapidos();
      estudioSujo = true;
      ligarRapidos();
    };
    document.querySelectorAll<HTMLButtonElement>('[data-est-rapido]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.estRapido as 'ativo' | 'mostrarAbertura' | 'fadeInicioFim' | 'assinatura';
        c[k] = k === 'assinatura' ? c.assinatura === false : !c[k];
        redesenhar();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-visor-tam]').forEach((b) =>
      b.addEventListener('click', () => {
        c.visorDiscreto = b.dataset.estVisorTam === 'P';
        redesenhar();
      })
    );
  };
  ligarRapidos();
  $('btn-reembaralhar')?.addEventListener('click', (e) => {
    recalcularPlano();
    irPara(tempo());
    atualizarMeta();
    const b = e.currentTarget as HTMLElement;
    const rot = b.querySelector('span');
    if (rot) {
      rot.textContent = 'Nova montagem!';
      setTimeout(() => (rot.textContent = 'Remontar'), 1400);
    }
  });

  const barra = $('tv-scrubber');
  if (barra) {
    const posicionar = (clientX: number) => {
      const r = barra.getBoundingClientRect();
      irPara(((clientX - r.left) / r.width) * p.duracaoMusica);
    };
    let arrastando = false;
    barra.addEventListener('pointerdown', (e) => {
      arrastando = true;
      barra.setPointerCapture(e.pointerId);
      posicionar(e.clientX);
    });
    barra.addEventListener('pointermove', (e) => arrastando && posicionar(e.clientX));
    barra.addEventListener('pointerup', () => (arrastando = false));
    barra.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') irPara(tempo() - 5);
      if (e.key === 'ArrowRight') irPara(tempo() + 5);
    });
  }

  // ---- Nome da fita
  const nome = $<HTMLInputElement>('est-nome');
  $('btn-renomear')?.addEventListener('click', () => {
    nome?.focus();
    nome?.select();
  });
  $<HTMLInputElement>('est-data-lugar')?.addEventListener('input', (e) => {
    if (p.fita.carimbo) p.fita.carimbo.dataLugarTexto = (e.target as HTMLInputElement).value;
    estudioSujo = true;
  });
  nome?.addEventListener('input', () => {
    p.fita.titulo = nome.value.trim() || 'minha fita';
    estudioSujo = true;
  });

  // ---- Abas
  document.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((btn) =>
    btn.addEventListener('click', () => {
      p.painel = btn.dataset.aba as PainelEstudio;
      document.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
        const sel = b === btn;
        b.classList.toggle('is-sel', sel);
        b.setAttribute('aria-pressed', String(sel));
      });
      atualizarPainel();
    })
  );

  // ---- Gravar
  const folha = $<HTMLDialogElement>('folha-formato');
  $('btn-exportar-mp4')?.addEventListener('click', () => {
    audio.pause();
    iconePlay(false);
    folha?.showModal();
  });
  $('folha-cancelar')?.addEventListener('click', () => folha?.close());
  document.querySelectorAll<HTMLButtonElement>('[data-gravar-formato]').forEach((btn) =>
    btn.addEventListener('click', () => {
      p.fita.formato = btn.dataset.gravarFormato as AspectoVideo;
      folha?.close();
      void iniciarRenderizacaoMp4();
    })
  );

  function atualizarMeta() {
    const m = $('est-meta');
    if (m) m.innerHTML = renderMetaEstudio();
    const tot = $('est-total');
    if (tot) tot.textContent = formatarMinSeg(p!.duracaoMusica);
  }

  function atualizarOsd() {
    const camada = $('osd-camada');
    if (camada) camada.innerHTML = renderOsdEstudio();
    iconePlay(!audio!.paused);
    estudioSujo = true;
  }

  function atualizarPainel() {
    const alvo = $('painel-estudio');
    if (!alvo) return;
    alvo.innerHTML = renderPainelEstudio();
    ligarPainel();
  }

  async function trocarMusica(arquivo: File) {
    const pa = p!;
    audio!.pause();
    iconePlay(false);
    pa.analisandoMusica = true;
    atualizarPainel();
    try {
      const analise = await analisarMusica(arquivo);
      URL.revokeObjectURL(pa.musicaUrl);
      pa.arquivoMusica = arquivo;
      pa.musicaUrl = URL.createObjectURL(arquivo);
      audio!.src = pa.musicaUrl;
      pa.fita.nomeMusica = (await nomeDaMusicaPelasTags(arquivo)) ?? limparNomeMusica(arquivo.name);
      pa.picosSegundos = analise.picosSegundos;
      pa.ritmo = analise.ritmo;
      pa.duracaoMusicaInteira = analise.duracaoSegundos;
      recalcularPlano();
      await new Promise<void>((r) => {
        if (audio!.readyState >= 1) r();
        else audio!.addEventListener('loadedmetadata', () => r(), { once: true });
      });
      irPara(0);
    } catch (erro) {
      console.error(erro);
      mostrarErro('Não consegui ler essa música', 'Tente um MP3, WAV ou M4A, ou um vídeo mais curto (até uns 5 minutos).', erro, 'trocando a música');
    }
    pa.analisandoMusica = false;
    atualizarMeta();
    atualizarPainel();
  }

  function ligarPainel() {
    const pa = p!;
    document.querySelectorAll<HTMLButtonElement>('[data-ir-aba]').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelector<HTMLButtonElement>(`[data-aba="${b.dataset.irAba}"]`)?.click();
        document.querySelector('.est-abas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    document.querySelector<HTMLButtonElement>('[data-ir-gravar]')?.addEventListener('click', () => $('btn-exportar-mp4')?.click());
    const c = pa.fita.carimbo!;
    document.querySelectorAll<HTMLButtonElement>('[data-est-filtro]').forEach((b) =>
      b.addEventListener('click', () => {
        pa.fita.filtro = b.dataset.estFiltro as FiltroVisual;
        pa.receita = undefined;
        estudioSujo = true;
        atualizarPainel();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-janela]').forEach((b) =>
      b.addEventListener('click', () => {
        c.janela = (b.dataset.estJanela || undefined) as '4:3' | 'cinema' | undefined;
        c.janela43 = undefined;
        pa.receita = undefined;
        estudioSujo = true;
        atualizarPainel();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-receita]').forEach((b) =>
      b.addEventListener('click', () => {
        const r = RECEITAS.find((x) => x.id === b.dataset.estReceita);
        if (!r) return;
        pa.receita = r.id;
        pa.fita.filtro = r.filtro;
        estudioSujo = true;
        c.janela = r.janela;
        c.janela43 = undefined;
        c.banho = r.banho;
        c.queima = r.queima;
        c.corteSuave = true;
        if (pa.fita.estilo !== r.estilo) {
          pa.fita.estilo = r.estilo;
          const t = tempo();
          recalcularPlano();
          irPara(t);
          atualizarMeta();
        }
        atualizarOsd();
        atualizarPainel();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-banho]').forEach((b) =>
      b.addEventListener('click', () => {
        c.banho = (b.dataset.estBanho || undefined) as BanhoCor | undefined;
        pa.receita = undefined;
        estudioSujo = true;
        atualizarPainel();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-modo]').forEach((b) =>
      b.addEventListener('click', () => {
        c.modoFita = b.dataset.estModo as 'SP' | 'LP' | 'EP';
        estudioSujo = true;
        atualizarPainel();
        void gerarMiniaturasEstilos();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-ritmo]').forEach((b) =>
      b.addEventListener('click', () => {
        pa.fita.estilo = b.dataset.estRitmo as EstiloMontagem;
        const t = tempo();
        recalcularPlano();
        irPara(t);
        atualizarMeta();
        atualizarPainel();
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-duracao]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = b.dataset.estDuracao!;
        pa.duracaoAlvo = v === 'inteira' ? 'inteira' : (Number(v) as 60 | 30);
        recalcularPlano();
        irPara(0);
        atualizarMeta();
        atualizarPainel();
      })
    );
    $<HTMLInputElement>('est-nome-musica')?.addEventListener('input', (e) => {
      pa.fita.nomeMusica = (e.target as HTMLTextAreaElement).value.replace(/\s+/g, ' ').trim() || 'sua música';
    });
    $<HTMLInputElement>('est-trocar-musica')?.addEventListener('change', (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) void trocarMusica(f);
    });
    $('est-abrir-trilhas')?.addEventListener('click', (e) => {
      const lista = $('est-lista-trilhas');
      if (!lista) return;
      lista.hidden = !lista.hidden;
      (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!lista.hidden));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-est-mixtape]').forEach((b) =>
      b.addEventListener('click', async () => {
        const faixa = MIXTAPE_FAIXAS.find((f) => f.id === b.dataset.estMixtape) ?? MIXTAPE_FAIXAS[0];
        void trocarMusica(await gerarArquivoMixtape(faixa));
      })
    );
    document.querySelectorAll<HTMLButtonElement>('[data-est-chave]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.estChave as 'mostrarAbertura' | 'ativo' | 'fadeInicioFim' | 'corteSuave' | 'janela43' | 'queima' | 'visorDiscreto';
        c[k] = !c[k];
        b.classList.toggle('is-on', c[k]);
        b.setAttribute('aria-checked', String(c[k]));
        atualizarOsd();
      })
    );
  }

  aoGerarMiniaturas = () => {
    if (p.painel === 'estilo' && vA.isConnected) atualizarPainel();
  };
  ligarPainel();
  void gerarMiniaturasEstilos();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

render();
