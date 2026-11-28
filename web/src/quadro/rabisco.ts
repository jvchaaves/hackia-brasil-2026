// Traço "feito à mão" em SVG: linhas levemente curvas, laços que passam do ponto de partida,
// caixas esboçadas, setas de caneta-tinteiro e pinceladas de espessura variável. Tudo determinístico
// pela semente (o id do elemento), para o desenho não "tremer" a cada render nem divergir entre o bot
// e uma aba de teste. Só geometria: nada de filtro SVG (o bot do Recall roda sem GPU a 15 fps).

import type { ElementoNoQuadro } from "./tipos";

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

/** Controles Catmull-Rom → Bézier do trecho i..i+1. */
function controles(p: Ponto[], i: number): [Ponto, Ponto] {
  const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
  return [
    [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
    [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
  ];
}

/** Trechos " C…" passando pelos pontos, sem o "M" inicial. */
function segmentos(p: Ponto[]): string {
  let d = "";
  for (let i = 0; i < p.length - 1; i++) {
    const [c1, c2] = controles(p, i);
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p[i + 1][0])},${f(p[i + 1][1])}`;
  }
  return d;
}

/** Curva suave (Catmull-Rom → Bézier cúbica) passando pelos pontos. */
export function curvaSuave(p: Ponto[]): string {
  if (p.length < 2) return "";
  return `M${f(p[0][0])},${f(p[0][1])}${segmentos(p)}`;
}

/** Ponto de uma Bézier cúbica em t. */
export function bezier(a: Ponto, c1: Ponto, c2: Ponto, b: Ponto, t: number): Ponto {
  const u = 1 - t;
  const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return [k0 * a[0] + k1 * c1[0] + k2 * c2[0] + k3 * b[0], k0 * a[1] + k1 * c1[1] + k2 * c2[1] + k3 * b[1]];
}

const amostrar = (fn: (t: number) => Ponto, n: number): Ponto[] => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

/** Reamostra a curva suave dos pontos (k pontos por trecho): a pincelada segue a curva, não o polígono. */
function reamostrar(p: Ponto[], k: number): Ponto[] {
  const out: Ponto[] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [c1, c2] = controles(p, i);
    for (let j = 1; j <= k; j++) out.push(bezier(p[i], c1, c2, p[i + 1], j / k));
  }
  return out;
}

/**
 * Pincelada de caneta-tinteiro: contorno FECHADO (para `fill`) de um traço de largura variável ao longo dos pontos.
 * "fuso": fina nas pontas e cheia no meio (corpo de seta, sublinhado); "ponta": cheia no começo e afina (farpa).
 * A pena inclinada a 45° engrossa os trechos que cruzam a pena, como na letra caligráfica.
 */
export function pinceladaMao(pts: Ponto[], largura: number, r: Aleatorio, perfil: "fuso" | "ponta" = "fuso"): string {
  const n = pts.length;
  if (n < 2) return "";
  const pena = -Math.PI / 4;
  const fase = r() * 6.28;
  const esq: Ponto[] = [], dir: Ponto[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const forma = perfil === "fuso" ? Math.pow(Math.sin(Math.PI * t), 0.6) : Math.pow(1 - t, 0.8);
    const caligrafia = 0.6 + 0.4 * Math.abs(Math.sin(Math.atan2(dy, dx) - pena));
    const tremor = 1 + 0.08 * Math.sin(t * 9 + fase);
    const meia = (largura / 2) * Math.max(0.12, forma * caligrafia * tremor);
    esq.push([pts[i][0] + nx * meia, pts[i][1] + ny * meia]);
    dir.push([pts[i][0] - nx * meia, pts[i][1] - ny * meia]);
  }
  dir.reverse();
  return `${curvaSuave(esq)} L${f(dir[0][0])},${f(dir[0][1])}${segmentos(dir)} Z`;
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

/**
 * Laço de destaque (caneta em volta de um elemento): cabe na elipse rx×ry. Diferente do elipseMao, o raio não
 * cresce em linha reta, que deixaria o trecho final correndo paralelo ao começo (a "cauda dupla" nos laços grandes).
 * Aqui a volta fecha por cima do próprio começo e só a ponta escapa para fora, como a pena que fecha o laço e sai.
 */
export function lacoMao(cx: number, cy: number, rx: number, ry: number, r: Aleatorio, voltas = 1.1): string {
  const n = 40;
  const a0 = -Math.PI * (0.55 + r() * 0.3); // começa no alto, à esquerda, como a mão direita
  const f1 = r() * 6.28, f2 = r() * 6.28;
  const amp = 0.03;
  const fuga = Math.min(8, 0.05 * Math.min(rx, ry)); // px que a ponta escapa no fim
  const fecha = 1 / voltas; // fração do traço em que a volta se completa
  const escala = 1 / (1 + amp * 1.6); // a ondulação não passa de rx×ry
  const pts: Ponto[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + t * Math.PI * 2 * voltas;
    const k = (1 + amp * Math.sin(a * 2 + f1) + amp * 0.6 * Math.sin(a * 3 + f2)) * escala;
    const u = t <= fecha ? 0 : (t - fecha) / (1 - fecha);
    const sai = fuga * u * u * (3 - 2 * u); // smoothstep: sai tangente, sem quina
    pts.push([cx + Math.cos(a) * ((rx - fuga) * k + sai), cy + Math.sin(a) * ((ry - fuga) * k + sai)]);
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

function pontosSublinhado(x1: number, x2: number, y: number, r: Aleatorio, n = 6): Ponto[] {
  const sobe = varia(r, 3) - 2;
  const pts: Ponto[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x1 + (x2 - x1) * t, y + sobe * t + varia(r, 1.4)]);
  }
  return pts;
}

/** Sublinhado de caneta: leve onda, sobe um pouco no fim. */
export function sublinhadoMao(x1: number, x2: number, y: number, r: Aleatorio): string {
  return curvaSuave(pontosSublinhado(x1, x2, y, r));
}

/** Sublinhado expressivo (para `fill`): a mesma onda, com a espessura variando como pincel. */
export function sublinhadoPincel(x1: number, x2: number, y: number, largura: number, r: Aleatorio): string {
  return pinceladaMao(reamostrar(pontosSublinhado(x1, x2, y, r, 6), 4), largura, r);
}

export interface SetaMao {
  /** Linha-guia do corpo (stroke, animada por stroke-dashoffset). Termina exatamente em `b`. */
  corpo: string;
  /** Farpas da ponta num traço só, levemente curvas (stroke). */
  ponta: string;
  /** Tinta da pena (fill): corpo cheio no meio e farpas que afinam. Entra depois da linha-guia. */
  tinta: string;
  meio: Ponto;
}

/**
 * Seta de caneta-tinteiro: corpo em Bézier cúbica assimétrica (sai mais curva e chega mais reta, como o pulso),
 * ponta com farpas curvas de tamanhos diferentes. `ladoFixo` (+1/−1) fixa para que lado a curva abre.
 */
export function setaMao(a: Ponto, b: Ponto, r: Aleatorio, curvatura = 0.18, ladoFixo?: number, peso = 5): SetaMao {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const sorteio = r() < 0.5 ? -1 : 1;
  const lado = ladoFixo ?? sorteio;
  const nx = -dy / len, ny = dx / len;
  // barriga parecida com a da antiga quadrática (pico ≈ curvatura/2 do comprimento), mas puxada para o começo
  const h = len * curvatura * (2 / 3) * lado;
  const h1 = h * (1.25 + varia(r, 0.1)), h2 = h * (0.75 + varia(r, 0.1));
  const c1: Ponto = [a[0] + dx * 0.3 + nx * h1, a[1] + dy * 0.3 + ny * h1];
  const c2: Ponto = [a[0] + dx * 0.7 + nx * h2, a[1] + dy * 0.7 + ny * h2];
  const corpo = `M${f(a[0])},${f(a[1])} C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(b[0])},${f(b[1])}`;
  const meio = bezier(a, c1, c2, b, 0.5);

  // tangente no fim = direção do segundo controle até b
  const ang = Math.atan2(b[1] - c2[1], b[0] - c2[0]);
  const tam = Math.min(18, 8 + len * 0.06);
  const aberto = 0.48 + varia(r, 0.06);
  const farpa = (comp: number, sinal: number) => ({
    fim: [b[0] - comp * Math.cos(ang + sinal * aberto), b[1] - comp * Math.sin(ang + sinal * aberto)] as Ponto,
    // controle num ângulo mais fechado: a farpa curva para dentro, como quem fecha a ponta num gesto só
    ctl: [b[0] - comp * 0.55 * Math.cos(ang + sinal * aberto * 0.7), b[1] - comp * 0.55 * Math.sin(ang + sinal * aberto * 0.7)] as Ponto,
  });
  const f1 = farpa(tam * (1.05 + varia(r, 0.1)), -1);
  const f2 = farpa(tam * (0.85 + varia(r, 0.08)), 1);
  const ponta =
    `M${f(f1.fim[0])},${f(f1.fim[1])} Q${f(f1.ctl[0])},${f(f1.ctl[1])} ${f(b[0])},${f(b[1])}` +
    ` Q${f(f2.ctl[0])},${f(f2.ctl[1])} ${f(f2.fim[0])},${f(f2.fim[1])}`;

  const quad = (p0: Ponto, c: Ponto, p1: Ponto) => (t: number): Ponto => {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
  };
  const tinta = [
    pinceladaMao(amostrar((t) => bezier(a, c1, c2, b, t), 18), peso, r),
    pinceladaMao(amostrar(quad(b, f1.ctl, f1.fim), 6), peso * 0.85, r, "ponta"),
    pinceladaMao(amostrar(quad(b, f2.ctl, f2.fim), 6), peso * 0.85, r, "ponta"),
  ].join(" ");
  return { corpo, ponta, tinta, meio };
}

/**
 * Foco guiado (para onde o olhar vai): o alvo do último gesto do professor. Elemento novo → ele mesmo;
 * `destacar` → o alvo; seta → as duas pontas. Devolve também o id do próprio gesto (a seta ativa não atenua).
 * O título é âncora: não vira foco nem atenua. Sem gesto além do título, o conjunto sai vazio (nada atenua).
 * Fica aqui, e não no Quadro.tsx, por ser lógica pura testável no Node sem DOM.
 */
export function idsEmFoco(lista: ElementoNoQuadro[]): Set<string> {
  const ultimo = lista.filter((e) => e.elemento.tipo !== "titulo").sort((a, b) => b.ordem - a.ordem)[0];
  if (!ultimo) return new Set();
  const el = ultimo.elemento;
  if (el.tipo === "destaque") return new Set([el.id, el.conteudo.alvo]);
  if (el.tipo === "seta") return new Set([el.id, el.conteudo.de, el.conteudo.para]);
  return new Set([el.id]);
}
