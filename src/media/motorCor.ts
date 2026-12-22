/**
 * Rebobina Visual Engine — motor de cor em WebGL2.
 *
 * O mesmo motor desenha a prévia ao vivo, as miniaturas dos estilos e os
 * quadros da exportação, então o que o usuário vê é o que sai no MP4.
 *
 * Passes por quadro:
 *   1. BASE     fonte → resolução interna (cover + weave + correção de cor)
 *   2. BRILHO   base → ¼ da saída, só as altas luzes            (se halation > 0)
 *   3. BLUR     separável H/V, 2 iterações                      (se halation > 0)
 *   4. FINAL    chroma bleed, nitidez, aberração, halation, tracking,
 *               head-switching, grão, scanlines, vinheta, vazamento, fade
 */
import { type PresetVisual } from '../domain/presets';

export interface OpcoesQuadro {
  /** Tempo em segundos na linha do tempo da música (define grão, tracking, etc.). */
  tempo: number;
  /** Multiplicador de desgaste (SP = 1, LP ≈ 1.5, EP ≈ 2.3). */
  desgaste?: number;
  /** 1 = imagem cheia, 0 = preto. */
  fade?: number;
  /** Intensidade geral do estilo, 0..1 (1 = preset como desenhado). */
  intensidade?: number;
  /** Proporção da janela da imagem (4/3, 2.39...) com tarjas pretas; undefined = tela cheia. */
  janelaAspecto?: number;
  /** Banho de cor (RGB 0..1) ou null para nenhum. */
  banho?: [number, number, number] | null;
  /** Luz estourando / queima de filme, 0..1. */
  queima?: number;
  sementeQueima?: number;
  /** Cena que está saindo, misturada por cima durante a transição suave. */
  transicao?: { fonte: FonteImagem; peso: number };
}

export type FonteImagem = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_BASE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uJanela;
uniform sampler2D uSrcB;
uniform vec2 uEscalaB;
uniform float uPesoB;
uniform vec2 uEscala;
uniform vec2 uDesloc;
uniform vec2 uMeioTexel;
uniform float uExpo, uTemp, uMatiz, uContraste, uSat, uPretos, uBrancos, uRolloff, uEstouro;
uniform vec3 uSombras, uLuzes;
uniform float uIntensidade;

const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);

vec3 amostra(vec2 uv) { return texture(uSrc, clamp(uv, 0.0, 1.0)).rgb; }
vec3 amostraB(vec2 uv) { return texture(uSrcB, clamp(uv, 0.0, 1.0)).rgb; }

vec3 ombro(vec3 x, float k) {
  vec3 acima = k + (1.0 - k) * (1.0 - exp(-(x - k) / (1.0 - k)));
  return mix(x, acima, step(k, x));
}

void main() {
  vec2 uv = ((vUv - 0.5) / uJanela) * uEscala + 0.5 + uDesloc;
  // Caixa 2x2 para reduzir serrilhado ao diminuir a resolução
  vec3 orig = 0.25 * (
    amostra(uv + vec2(-uMeioTexel.x, -uMeioTexel.y)) +
    amostra(uv + vec2( uMeioTexel.x, -uMeioTexel.y)) +
    amostra(uv + vec2(-uMeioTexel.x,  uMeioTexel.y)) +
    amostra(uv + vec2( uMeioTexel.x,  uMeioTexel.y)));
  if (uPesoB > 0.0) {
    vec2 uvB = ((vUv - 0.5) / uJanela) * uEscalaB + 0.5 + uDesloc;
    vec3 sB = 0.25 * (
      amostraB(uvB + vec2(-uMeioTexel.x, -uMeioTexel.y)) +
      amostraB(uvB + vec2( uMeioTexel.x, -uMeioTexel.y)) +
      amostraB(uvB + vec2(-uMeioTexel.x,  uMeioTexel.y)) +
      amostraB(uvB + vec2( uMeioTexel.x,  uMeioTexel.y)));
    orig = mix(orig, sB, uPesoB);
  }

  // Exposição e balanço de branco em luz linear
  vec3 c = pow(orig, vec3(2.2));
  c *= exp2(uExpo);
  c *= vec3(1.0 + uTemp * 0.55, 1.0 - uMatiz * 0.35, 1.0 - uTemp * 0.55);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));

  // Altas luzes: película comprime, CCD estoura
  c = mix(c, ombro(c, 0.6), uRolloff);
  c = mix(c, clamp(c * 1.12, 0.0, 1.0), uEstouro);
  c = clamp(c, 0.0, 1.0);

  // Contraste: curva em S acima de 1, achatamento abaixo
  if (uContraste >= 1.0) {
    vec3 s = c * c * (3.0 - 2.0 * c);
    c = mix(c, s, clamp((uContraste - 1.0) * 2.5, 0.0, 1.0));
  } else {
    c = mix(vec3(0.5), c, uContraste);
  }

  // Pretos lavados / teto dos brancos
  c = uPretos + c * (uBrancos - uPretos);

  // Saturação e split-toning
  float l = dot(c, LUM);
  c = mix(vec3(l), c, uSat);
  c += uSombras * pow(1.0 - l, 2.0) + uLuzes * pow(l, 2.0);

  o = vec4(clamp(mix(orig, c, uIntensidade), 0.0, 1.0), 1.0);
}`;

const FRAG_BRILHO = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uBase;
uniform float uLimiar;
void main() {
  vec3 c = texture(uBase, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float w = smoothstep(uLimiar, min(1.0, uLimiar + 0.25), l);
  o = vec4(c * w, 1.0);
}`;

const FRAG_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 s = texture(uTex, vUv).rgb * 0.227027;
  s += (texture(uTex, vUv + uDir * 1.0).rgb + texture(uTex, vUv - uDir * 1.0).rgb) * 0.1945946;
  s += (texture(uTex, vUv + uDir * 2.0).rgb + texture(uTex, vUv - uDir * 2.0).rgb) * 0.1216216;
  s += (texture(uTex, vUv + uDir * 3.0).rgb + texture(uTex, vUv - uDir * 3.0).rgb) * 0.054054;
  s += (texture(uTex, vUv + uDir * 4.0).rgb + texture(uTex, vUv - uDir * 4.0).rgb) * 0.016216;
  o = vec4(s, 1.0);
}`;

const FRAG_FINAL = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uBase;
uniform sampler2D uHalo;
uniform vec2 uRes;
uniform vec2 uBaseTexel;
uniform float uTempo, uQuadro, uDesgaste, uFade, uIntensidade;
uniform float uGrao, uTamGrao, uHalation, uVinheta, uAberracao, uNitidez;
uniform vec3 uHaloCor;
uniform float uScan, uChroma, uTracking, uRuido, uHead, uFlicker, uVazamento, uCantos;
uniform vec2 uJanelaF;
uniform vec3 uBanho;
uniform float uBanhoForca, uQueima, uSementeQ;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash1(float n) { return fract(sin(n) * 43758.5453); }
float suave(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f));
}
vec3 paraYiq(vec3 c) {
  return vec3(dot(c, vec3(0.299, 0.587, 0.114)),
              dot(c, vec3(0.596, -0.274, -0.322)),
              dot(c, vec3(0.211, -0.523, 0.312)));
}
vec3 paraRgb(vec3 y) {
  return vec3(y.x + 0.956 * y.y + 0.621 * y.z,
              y.x - 0.272 * y.y - 0.647 * y.z,
              y.x - 1.106 * y.y + 1.703 * y.z);
}
float graoValor(vec2 p, float q) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(q * 7.13, q * 3.71);
  return mix(mix(hash(i + o), hash(i + o + vec2(1.0, 0.0)), f.x),
             mix(hash(i + o + vec2(0.0, 1.0)), hash(i + o + vec2(1.0, 1.0)), f.x), f.y);
}
float luma(vec2 uv) { return dot(texture(uBase, uv).rgb, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 uv = vUv;
  float yTopo = 1.0 - vUv.y;
  float linha = floor(yTopo * uRes.y);
  float d = uDesgaste;
  float k = uIntensidade;

  // --- Tracking: faixa instável que desce pela tela + ondulação fina
  float faixa = 0.0;
  float desloc = 0.0;
  if (uTracking > 0.0) {
    float pos = fract(uTempo * 0.045 + suave(uTempo * 0.21) * 0.6);
    float dist = abs(yTopo - pos);
    faixa = smoothstep(0.035 * d, 0.0, dist) * step(0.55, suave(uTempo * 0.37 + 3.0));
    desloc += (hash(vec2(floor(linha * 0.5), uQuadro)) - 0.5) * 0.014 * faixa * uTracking * d;
    desloc += (suave(linha * 0.035 + uTempo * 2.7) - 0.5) * 0.0018 * uTracking * d;
  }
  // --- Head switching: barrinha torta no rodapé
  float head = smoothstep(0.962, 0.976, yTopo) * uHead;
  desloc += head * (0.008 + 0.016 * hash(vec2(linha, uQuadro))) * min(d, 1.6);
  uv.x += desloc * k;

  // --- Luma com nitidez (halo de filmadora) ou amaciamento
  vec2 tx = uBaseTexel * 1.5;
  float yc = luma(uv);
  float yb = 0.25 * (luma(uv + vec2(tx.x, 0.0)) + luma(uv - vec2(tx.x, 0.0)) +
                     luma(uv + vec2(0.0, tx.y)) + luma(uv - vec2(0.0, tx.y)));
  float Y = yc + uNitidez * k * (yc - yb) * 1.6;

  // --- Chroma bleed: a cor escorre na horizontal e atrasa à direita
  vec3 yiqC = paraYiq(texture(uBase, uv).rgb);
  vec2 iq = yiqC.yz;
  float cb = uChroma * d * k;
  if (cb > 0.0) {
    float passo = uBaseTexel.x * (1.0 + 2.2 * cb);
    vec2 base = uv + vec2(uBaseTexel.x * 1.6 * cb, 0.0);
    vec2 soma = vec2(0.0);
    float pesoTotal = 0.0;
    for (int i = -3; i <= 3; i++) {
      float w = 1.0 - abs(float(i)) / 4.0;
      soma += paraYiq(texture(uBase, base + vec2(float(i) * passo, 0.0)).rgb).yz * w;
      pesoTotal += w;
    }
    iq = mix(iq, soma / pesoTotal, clamp(cb, 0.0, 1.0));
  }
  vec3 col = paraRgb(vec3(Y, iq));

  // --- Aberração cromática radial
  if (uAberracao > 0.0) {
    vec2 dir = (uv - 0.5) * uAberracao * k * 0.006;
    vec3 c0 = texture(uBase, uv).rgb;
    col.r += texture(uBase, uv + dir).r - c0.r;
    col.b += texture(uBase, uv - dir).b - c0.b;
  }

  // --- Halation (tela/screen)
  if (uHalation > 0.0) {
    vec3 h = texture(uHalo, uv).rgb * uHaloCor * uHalation * k * 2.2;
    col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - clamp(h, 0.0, 1.0));
  }

  // --- Vazamento de luz (película)
  if (uVazamento > 0.0) {
    float pulso = pow(suave(uTempo * 0.35 + 7.0), 2.0);
    vec2 centro = vec2(1.05, 0.25 + 0.5 * suave(uTempo * 0.11 + 2.0));
    float m = smoothstep(0.9, 0.0, length((vUv - centro) * vec2(1.3, 1.0)));
    vec3 vaz = vec3(1.0, 0.42, 0.15) * m * pulso * uVazamento * k;
    col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - vaz);
  }

  // --- Banho de cor: imagem de uma cor só (sombras quase pretas, luzes claras tingidas)
  if (uBanhoForca > 0.0) {
    float lb = dot(clamp(col, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    vec3 escuro = uBanho * 0.1;
    vec3 claro = mix(uBanho, vec3(1.0), 0.38);
    vec3 tinto = mix(escuro, claro, smoothstep(0.02, 0.95, lb));
    col = mix(col, tinto, uBanhoForca * k);
  }

  // --- Luz estourando / queima de filme no corte: mancha quente que entra pela lateral
  if (uQueima > 0.0) {
    float q = sqrt(uQueima);
    float daEsquerda = step(0.5, hash1(uSementeQ));
    float xb = mix(1.0 - vUv.x, vUv.x, daEsquerda);
    vec2 c1 = vec2(mix(0.9, 0.1, daEsquerda), 0.25 + 0.5 * hash1(uSementeQ * 5.1 + 1.3));
    float nucleo = smoothstep(0.42, 0.0, length((vUv - c1) * vec2(1.0, 1.5)));
    float borda = smoothstep(0.55, 0.0, xb) * (0.55 + 0.45 * suave(vUv.y * 6.0 + uSementeQ * 11.0 + uTempo * 2.5));
    vec3 laranja = vec3(1.0, 0.36, 0.08);
    vec3 ambarClaro = vec3(1.0, 0.78, 0.45);
    vec3 corQ = mix(laranja, ambarClaro, nucleo);
    float aQ = clamp((borda * 1.1 + nucleo * 0.9) * q, 0.0, 0.95);
    // a película queimada "toma" a imagem: puxa para o laranja e clareia, sem virar branco chapado
    vec3 queimado = clamp(col, 0.0, 1.0) * 0.35 + corQ * 0.85;
    col = mix(col, queimado, aQ);
  }

  // --- Flicker de lâmpada / AGC
  col *= 1.0 + (suave(uTempo * 17.0) - 0.5) * uFlicker * 2.0 * k;

  // --- Ruído de fita: riscos brancos e chuvisco na faixa de tracking
  if (uRuido > 0.0) {
    float limiar = 1.0 - 0.0035 * uRuido * d * d;
    float sorteio = hash(vec2(linha, uQuadro));
    if (sorteio > limiar) {
      float seg = hash(vec2(floor(vUv.x * uRes.x / 6.0), linha + uQuadro));
      col = mix(col, vec3(0.92), step(0.45, seg) * 0.7 * k);
    }
  }
  float chuvisco = clamp(faixa * 0.4 * uTracking * d + head * 0.35, 0.0, 0.85) * k;
  col = mix(col, vec3(hash(gl_FragCoord.xy + uQuadro * 1.7)), chuvisco);

  // --- Grão orgânico: ruído interpolado em duas escalas, mais forte nos meios-tons
  if (uGrao > 0.0) {
    float n = graoValor(gl_FragCoord.xy / max(uTamGrao, 1.0), uQuadro) * 0.7
            + graoValor(gl_FragCoord.xy / max(uTamGrao * 0.5, 1.0) + 31.7, uQuadro + 5.0) * 0.3;
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    float peso = 0.3 + 0.7 * (1.0 - pow(abs(l * 2.0 - 1.0), 2.0));
    col += (n - 0.5) * 2.0 * uGrao * peso * k * (0.85 + 0.15 * min(d, 2.0));
  }

  // --- Scanlines (proporcionais à resolução)
  if (uScan > 0.0) {
    float periodo = max(2.0, uRes.y / 270.0);
    col *= 1.0 - uScan * k * (0.5 - 0.5 * cos(6.2831853 * gl_FragCoord.y / periodo));
  }

  // --- Vinheta elíptica suave
  float r = length((vUv - 0.5) / uJanelaF * 2.0);
  col *= 1.0 - uVinheta * k * smoothstep(0.55, 1.45, r);

  // --- Cantos arredondados de projetor
  if (uCantos > 0.0) {
    vec2 p = (vUv - 0.5) * uRes;
    vec2 resJ = uRes * uJanelaF;
    float raio = resJ.y * 0.07;
    vec2 b = resJ * 0.5 - vec2(raio) - resJ.y * 0.012;
    float dd = length(max(abs(p) - b, 0.0)) - raio;
    col *= mix(1.0, 1.0 - smoothstep(-uRes.y * 0.02, 0.0, dd), uCantos * k);
  }

  // Janela 4:3: tarjas pretas fora da imagem (borda de 1 px suave)
  vec2 dj = abs(vUv - 0.5) - uJanelaF * 0.5;
  float px = 1.0 / min(uRes.x, uRes.y);
  float dentro = (1.0 - smoothstep(-px, px, dj.x)) * (1.0 - smoothstep(-px, px, dj.y));
  o = vec4(clamp(col * uFade * dentro, 0.0, 1.0), 1.0);
}`;

interface Programa {
  prog: WebGLProgram;
  u: (nome: string) => WebGLUniformLocation | null;
}

interface Alvo {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

let suporteWebGL2: boolean | null = null;

export function suportaWebGL2(): boolean {
  if (suporteWebGL2 !== null) return suporteWebGL2;
  try {
    const c = document.createElement('canvas');
    suporteWebGL2 = Boolean(c.getContext('webgl2'));
  } catch {
    suporteWebGL2 = false;
  }
  return suporteWebGL2;
}

function dimensoesFonte(fonte: FonteImagem): [number, number] {
  if (fonte instanceof HTMLVideoElement) return [fonte.videoWidth, fonte.videoHeight];
  if (fonte instanceof HTMLImageElement) return [fonte.naturalWidth, fonte.naturalHeight];
  return [fonte.width, fonte.height];
}

export class MotorCor {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private texFonte: WebGLTexture;
  private texFonteB: WebGLTexture;
  private pBase: Programa;
  private pBrilho: Programa;
  private pBlur: Programa;
  private pFinal: Programa;
  private alvoBase: Alvo | null = null;
  private haloA: Alvo | null = null;
  private haloB: Alvo | null = null;
  private largura = 0;
  private altura = 0;

  /** Retorna null se o navegador não tiver WebGL2 (use o plano B em Canvas 2D). */
  static criar(largura: number, altura: number, canvas?: HTMLCanvasElement): MotorCor | null {
    if (!suportaWebGL2()) return null;
    try {
      return new MotorCor(largura, altura, canvas);
    } catch (erro) {
      console.warn('[Rebobina] WebGL2 indisponível, usando plano B.', erro);
      return null;
    }
  }

  private constructor(largura: number, altura: number, canvas?: HTMLCanvasElement) {
    this.canvas = canvas ?? document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('Sem WebGL2');
    this.gl = gl;

    this.pBase = this.compilar(FRAG_BASE);
    this.pBrilho = this.compilar(FRAG_BRILHO);
    this.pBlur = this.compilar(FRAG_BLUR);
    this.pFinal = this.compilar(FRAG_FINAL);

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vao = vao;

    this.texFonte = this.novaTextura();
    this.texFonteB = this.novaTextura();
    this.redimensionar(largura, altura);
  }

  redimensionar(largura: number, altura: number) {
    largura = Math.max(2, Math.round(largura));
    altura = Math.max(2, Math.round(altura));
    if (largura === this.largura && altura === this.altura) return;
    this.largura = largura;
    this.altura = altura;
    this.canvas.width = largura;
    this.canvas.height = altura;
    const hw = Math.max(2, Math.ceil(largura / 4));
    const hh = Math.max(2, Math.ceil(altura / 4));
    this.haloA = this.recriarAlvo(this.haloA, hw, hh);
    this.haloB = this.recriarAlvo(this.haloB, hw, hh);
    this.alvoBase = null; // depende do preset; recriado sob demanda
  }

  /** Desenha um quadro tratado no canvas do motor. Retorna false se a fonte ainda não tem imagem. */
  desenhar(fonte: FonteImagem, preset: PresetVisual, opcoes: OpcoesQuadro): boolean {
    const [sw, sh] = dimensoesFonte(fonte);
    if (!sw || !sh) return false;
    const gl = this.gl;
    const W = this.largura;
    const H = this.altura;
    const tempo = opcoes.tempo;
    const quadro = Math.floor(tempo * 24);
    const desgaste = opcoes.desgaste ?? 1;
    const fade = opcoes.fade ?? 1;
    const k = opcoes.intensidade ?? 1;
    const { cor, textura, analogico } = preset;

    // Envia o quadro da fonte (e da cena que sai, se houver transição) para a GPU
    if (!this.enviar(this.texFonte, fonte)) return false;
    let pesoB = 0;
    let escalaB: [number, number] = [1, 1];
    const tr = opcoes.transicao;
    if (tr && tr.peso > 0.001) {
      const [bw0, bh0] = dimensoesFonte(tr.fonte);
      if (bw0 && bh0 && this.enviar(this.texFonteB, tr.fonte)) {
        pesoB = Math.min(1, tr.peso);
        const aspB = bw0 / bh0;
        const aspAlvo = opcoes.janelaAspecto ?? W / H;
        escalaB = aspB > aspAlvo ? [aspAlvo / aspB, 1] : [1, aspB / aspAlvo];
      }
    }

    // 1. BASE em resolução interna
    const bw = Math.max(2, Math.round(W * preset.resolucao[0]));
    const bh = Math.max(2, Math.round(H * preset.resolucao[1]));
    if (!this.alvoBase || this.alvoBase.w !== bw || this.alvoBase.h !== bh) {
      this.alvoBase = this.recriarAlvo(this.alvoBase, bw, bh);
    }
    const aspFonte = sw / sh;
    const aspTela = W / H;
    let janela: [number, number] = [1, 1];
    const aj = opcoes.janelaAspecto;
    if (aj) {
      janela = aspTela > aj ? [aj / aspTela, 1] : [1, aspTela / aj];
    }
    const aspSaida = aj ?? aspTela;
    const escala: [number, number] =
      aspFonte > aspSaida ? [aspSaida / aspFonte, 1] : [1, aspFonte / aspSaida];
    const weave = analogico.weave * k;
    const desloc: [number, number] = [
      (this.suave(tempo * 5.3) - 0.5) * 0.004 * weave,
      (this.suave(tempo * 4.1 + 9) - 0.5) * 0.006 * weave,
    ];
    // meio texel do destino medido em UV da fonte
    const meio: [number, number] = [(0.5 * escala[0]) / bw, (0.5 * escala[1]) / bh];

    this.usar(this.pBase, this.alvoBase);
    this.tex(this.pBase, 'uSrc', this.texFonte, 0);
    this.tex(this.pBase, 'uSrcB', pesoB > 0 ? this.texFonteB : this.texFonte, 1);
    const ub = this.pBase.u;
    gl.uniform1f(ub('uPesoB'), pesoB);
    gl.uniform2f(ub('uEscalaB'), escalaB[0], escalaB[1]);
    gl.uniform2f(ub('uEscala'), escala[0], escala[1]);
    gl.uniform2f(ub('uJanela'), janela[0], janela[1]);
    gl.uniform2f(ub('uDesloc'), desloc[0], desloc[1]);
    gl.uniform2f(ub('uMeioTexel'), meio[0], meio[1]);
    gl.uniform1f(ub('uExpo'), cor.exposicao);
    gl.uniform1f(ub('uTemp'), cor.temperatura);
    gl.uniform1f(ub('uMatiz'), cor.matiz);
    gl.uniform1f(ub('uContraste'), cor.contraste);
    gl.uniform1f(ub('uSat'), cor.saturacao);
    gl.uniform1f(ub('uPretos'), cor.pretos);
    gl.uniform1f(ub('uBrancos'), cor.brancos);
    gl.uniform1f(ub('uRolloff'), cor.rolloff);
    gl.uniform1f(ub('uEstouro'), cor.estouro);
    gl.uniform3fv(ub('uSombras'), cor.sombras);
    gl.uniform3fv(ub('uLuzes'), cor.luzes);
    gl.uniform1f(ub('uIntensidade'), k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2–3. HALATION
    const usaHalo = textura.halation > 0 && k > 0;
    if (usaHalo && this.haloA && this.haloB) {
      this.usar(this.pBrilho, this.haloA);
      this.tex(this.pBrilho, 'uBase', this.alvoBase.tex, 0);
      gl.uniform1f(this.pBrilho.u('uLimiar'), textura.halationLimiar);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const raio = textura.halationRaio * 1.5;
      for (let i = 0; i < 2; i++) {
        this.usar(this.pBlur, this.haloB);
        this.tex(this.pBlur, 'uTex', this.haloA.tex, 0);
        gl.uniform2f(this.pBlur.u('uDir'), raio / this.haloA.w, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        this.usar(this.pBlur, this.haloA);
        this.tex(this.pBlur, 'uTex', this.haloB.tex, 0);
        gl.uniform2f(this.pBlur.u('uDir'), 0, raio / this.haloA.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    // 4. FINAL na tela
    this.usar(this.pFinal, null);
    this.tex(this.pFinal, 'uBase', this.alvoBase.tex, 0);
    this.tex(this.pFinal, 'uHalo', this.haloA!.tex, 1);
    const uf = this.pFinal.u;
    gl.uniform2f(uf('uRes'), W, H);
    gl.uniform2f(uf('uJanelaF'), janela[0], janela[1]);
    gl.uniform3fv(uf('uBanho'), opcoes.banho ?? [1, 1, 1]);
    gl.uniform1f(uf('uBanhoForca'), opcoes.banho ? 0.88 : 0);
    gl.uniform1f(uf('uQueima'), Math.max(0, Math.min(1, opcoes.queima ?? 0)));
    gl.uniform1f(uf('uSementeQ'), opcoes.sementeQueima ?? 0);
    gl.uniform2f(uf('uBaseTexel'), 1 / bw, 1 / bh);
    gl.uniform1f(uf('uTempo'), tempo);
    gl.uniform1f(uf('uQuadro'), quadro % 9973);
    gl.uniform1f(uf('uDesgaste'), desgaste);
    gl.uniform1f(uf('uFade'), Math.max(0, Math.min(1, fade)));
    gl.uniform1f(uf('uIntensidade'), k);
    gl.uniform1f(uf('uGrao'), textura.grao);
    gl.uniform1f(uf('uTamGrao'), textura.tamanhoGrao * Math.max(1, H / 720));
    gl.uniform1f(uf('uHalation'), usaHalo ? textura.halation : 0);
    gl.uniform3fv(uf('uHaloCor'), textura.halationCor);
    gl.uniform1f(uf('uVinheta'), textura.vinheta);
    gl.uniform1f(uf('uAberracao'), textura.aberracao);
    gl.uniform1f(uf('uNitidez'), textura.nitidez);
    gl.uniform1f(uf('uScan'), analogico.scanlines);
    gl.uniform1f(uf('uChroma'), analogico.chromaBleed);
    gl.uniform1f(uf('uTracking'), analogico.tracking);
    gl.uniform1f(uf('uRuido'), analogico.ruido);
    gl.uniform1f(uf('uHead'), analogico.headSwitch);
    gl.uniform1f(uf('uFlicker'), analogico.flicker);
    gl.uniform1f(uf('uVazamento'), analogico.vazamentoLuz);
    gl.uniform1f(uf('uCantos'), analogico.cantos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  /** True se o último quadro desenhado saiu praticamente preto (amostra 5 pontos). */
  quadroEscuro(): boolean {
    const gl = this.gl;
    const px = new Uint8Array(4);
    let soma = 0;
    const pontos: [number, number][] = [
      [0.5, 0.5],
      [0.25, 0.3],
      [0.75, 0.3],
      [0.25, 0.7],
      [0.75, 0.7],
    ];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const [x, y] of pontos) {
      gl.readPixels(Math.floor(this.largura * x), Math.floor(this.altura * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      soma += px[0] + px[1] + px[2];
    }
    return soma / (pontos.length * 3) < 6;
  }

  destruir() {
    const ext = this.gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
  }

  // ---------- utilitários ----------

  private suave(x: number): number {
    const h = (n: number) => {
      const s = Math.sin(n) * 43758.5453;
      return s - Math.floor(s);
    };
    const i = Math.floor(x);
    const f = x - i;
    return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f);
  }

  private compilar(fragSrc: string): Programa {
    const gl = this.gl;
    const sh = (tipo: number, src: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) ?? 'erro no shader');
      }
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fragSrc));
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) ?? 'erro no programa');
    }
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      prog,
      u: (nome) => {
        if (!cache.has(nome)) cache.set(nome, gl.getUniformLocation(prog, nome));
        return cache.get(nome)!;
      },
    };
  }

  private enviar(tex: WebGLTexture, fonte: FonteImagem): boolean {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
      return true;
    } catch {
      return false;
    } finally {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    }
  }

  private novaTextura(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private recriarAlvo(antigo: Alvo | null, w: number, h: number): Alvo {
    const gl = this.gl;
    if (antigo) {
      gl.deleteFramebuffer(antigo.fbo);
      gl.deleteTexture(antigo.tex);
    }
    const tex = this.novaTextura();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  private usar(p: Programa, alvo: Alvo | null) {
    const gl = this.gl;
    gl.useProgram(p.prog);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, alvo ? alvo.fbo : null);
    gl.viewport(0, 0, alvo ? alvo.w : this.largura, alvo ? alvo.h : this.altura);
  }

  private tex(p: Programa, nome: string, t: WebGLTexture, unidade: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unidade);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(p.u(nome), unidade);
  }
}
