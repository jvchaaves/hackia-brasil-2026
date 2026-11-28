// Traço "feito à mão" em SVG: linhas levemente curvas, laços que passam do ponto de partida,
// caixas esboçadas e setas curvas. Tudo determinístico pela semente (o id do elemento), para o
// desenho não "tremer" a cada render nem divergir entre o bot e uma aba de teste.

export type Ponto = [number, number];
export type Aleatorio = () => number;

/** Hash FNV-1a de um texto, usado como semente. */
export function semente(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** PRNG mulberry32: rápido e estável entre navegadores. */
export function aleatorio(seed: number | string): Aleatorio {
  let a = typeof seed === "string" ? semente(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const varia = (r: Aleatorio, amp: number) => (r() * 2 - 1) * amp;
const f = (n: number) => (Math.round(n * 10) / 10).toString();

/** Rotação natural em graus, entre -max e +max, estável pelo id. */
export const rotacaoNatural = (id: string, max = 1) => Math.round(varia(aleatorio(`rot:${id}`), max) * 100) / 100;

/** Curva suave (Catmull-Rom → Bézier cúbica) passando pelos pontos. */
export function curvaSuave(p: Ponto[]): string {
  if (p.length < 2) return "";
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
    const c1: Ponto = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Ponto = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

/** Linha à mão: leve barriga no meio e pontas um pouco tremidas. */
export function linhaMao(x1: number, y1: number, x2: number, y2: number, r: Aleatorio, curva = 1): string {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  const barriga = varia(r, Math.min(5, len * 0.025) * curva);
  const j = Math.min(1.6, len * 0.01);
  const mx = (x1 + x2) / 2 + nx * barriga, my = (y1 + y2) / 2 + ny * barriga;
  return `M${f(x1 + varia(r, j))},${f(y1 + varia(r, j))} Q${f(mx)},${f(my)} ${f(x2 + varia(r, j))},${f(y2 + varia(r, j))}`;
}

/** Polígono esboçado: cada lado é uma linha à mão que passa um pouco do canto. */
export function poligonoMao(pts: Ponto[], r: Aleatorio, fechar = true, passa = 4): string {
  const lados = fechar ? pts.length : pts.length - 1;
  const partes: string[] = [];
  for (let i = 0; i < lados; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    const ea = passa * (0.3 + r()), eb = passa * (0.3 + r());
    partes.push(linhaMao(ax - ux * ea, ay - uy * ea, bx + ux * eb, by + uy * eb, r));
  }
  return partes.join(" ");
}

/** Laço à mão (círculo/elipse de caneta): raio ondulado e fim que passa do começo. */
export function elipseMao(cx: number, cy: number, rx: number, ry: number, r: Aleatorio, voltas = 1.1): string {
  const n = 32;
  const a0 = r() * Math.PI * 2;
  const f1 = r() * 6.28, f2 = r() * 6.28;
  const amp = 0.03;
  const pts: Ponto[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + t * Math.PI * 2 * voltas;
    const k = 1 + amp * Math.sin(a * 2 + f1) + amp * 0.6 * Math.sin(a * 3 + f2) + t * 0.03;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return curvaSuave(pts);
}

/** Contorno orgânico de "squircle" (caixa arredondada esboçada), fechado com sobreposição. */
export function caixaMao(x: number, y: number, w: number, h: number, r: Aleatorio, expoente = 5): string {
  const cx = x + w / 2, cy = y + h / 2, a = w / 2, b = h / 2;
  const n = 40;
  const a0 = r() * Math.PI * 2;
  const f1 = r() * 6.28;
  const pts: Ponto[] = [];
  for (let i = 0; i <= n + 3; i++) {
    const t = a0 + (i / n) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const k = 1 + 0.012 * Math.sin(t * 3 + f1) + (i > n ? 0.02 : 0);
    pts.push([
      cx + a * k * Math.sign(c) * Math.pow(Math.abs(c), 2 / expoente),
      cy + b * k * Math.sign(s) * Math.pow(Math.abs(s), 2 / expoente),
    ]);
  }
  return curvaSuave(pts);
}

/** Mancha de aquarela: contorno irregular, para preencher atrás do traço. */
export function manchaMao(cx: number, cy: number, rx: number, ry: number, r: Aleatorio): string {
  const n = 18;
  const fases = [r() * 6.28, r() * 6.28, r() * 6.28];
  const pts: Ponto[] = [];
  for (let i = 0; i <= n + 2; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.06 * Math.sin(a * 2 + fases[0]) + 0.04 * Math.sin(a * 3 + fases[1]) + 0.03 * Math.sin(a * 5 + fases[2]);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return curvaSuave(pts) + " Z";
}

/** Sublinhado de caneta: leve onda, sobe um pouco no fim. */
export function sublinhadoMao(x1: number, x2: number, y: number, r: Aleatorio): string {
  const n = 6;
  const sobe = varia(r, 3) - 2;
  const pts: Ponto[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x1 + (x2 - x1) * t, y + sobe * t + varia(r, 1.4)]);
  }
  return curvaSuave(pts);
}

export interface SetaMao { corpo: string; ponta: string; meio: Ponto }

/** Seta curva com ponta em dois traços, como quem desenha com a caneta. */
export function setaMao(a: Ponto, b: Ponto, r: Aleatorio, curvatura = 0.18, ladoFixo?: number): SetaMao {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const sorteio = r() < 0.5 ? -1 : 1;
  const lado = ladoFixo ?? sorteio;
  const cx = (a[0] + b[0]) / 2 - (dy / len) * len * curvatura * lado;
  const cy = (a[1] + b[1]) / 2 + (dx / len) * len * curvatura * lado;
  const corpo = `M${f(a[0])},${f(a[1])} Q${f(cx)},${f(cy)} ${f(b[0])},${f(b[1])}`;
  // tangente no fim = direção do ponto de controle até b
  const tx = b[0] - cx, ty = b[1] - cy;
  const tl = Math.hypot(tx, ty) || 1;
  const ang = Math.atan2(ty / tl, tx / tl);
  const tam = Math.min(18, 8 + len * 0.06);
  const aberto = 0.5 + varia(r, 0.06);
  const p1: Ponto = [b[0] - tam * Math.cos(ang - aberto), b[1] - tam * Math.sin(ang - aberto)];
  const p2: Ponto = [b[0] - tam * Math.cos(ang + aberto), b[1] - tam * Math.sin(ang + aberto)];
  const ponta = `M${f(p1[0])},${f(p1[1])} L${f(b[0])},${f(b[1])} L${f(p2[0])},${f(p2[1])}`;
  // ponto da curva em t = 0,5
  const meio: Ponto = [0.25 * a[0] + 0.5 * cx + 0.25 * b[0], 0.25 * a[1] + 0.5 * cy + 0.25 * b[1]];
  return { corpo, ponta, meio };
}
