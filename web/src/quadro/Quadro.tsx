"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { ALTURA, LARGURA, retanguloDaArea, type Retangulo } from "./estado";
import { compilarExpressao } from "./expressao";
import { texParaHtml } from "./tex";
import type {
  ConteudoDiagrama,
  ConteudoFigura,
  ConteudoGraficoFuncao,
  LigacaoDiagrama,
  ElementoNoQuadro,
  EstadoQuadro,
} from "./tipos";
import "./quadro.css";

// Classes de quadro.css (prefixo qd-). CSS global: a regra turbopack "*.css" do next.config desliga os CSS Modules.
const s = new Proxy({} as Record<string, string>, { get: (_, k) => `qd-${String(k)}` });

/** O quadro em 1280×720. Só desenha o estado; quem aplica eventos é a página. */
export function Quadro({ estado }: { estado: EstadoQuadro }) {
  const { preferencias, roteiro } = estado;
  const principais = estado.elementos.filter((e) => e.area !== null);
  const classes = [s.quadro, preferencias.menos_estimulo && s.menosEstimulo, preferencias.texto_ampliado && s.ampliado, roteiro && s.comRoteiro]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} style={{ width: LARGURA, height: ALTURA }} data-quadro>
      {principais.map((e) => {
        const r = retanguloDaArea(e.area!);
        return (
          <div key={`${e.elemento.id}-${e.ordem}`} className={s.celula} style={posicionar(r)} data-id={e.elemento.id}>
            {renderizar(e, r)}
          </div>
        );
      })}
      {roteiro && (
        <ol className={s.roteiro}>
          {roteiro.passos.map((p, i) => (
            <li key={p} className={i === roteiro.atual ? s.passoAtual : i < roteiro.atual ? s.passoFeito : ""}>{p}</li>
          ))}
        </ol>
      )}
      <Sobreposicao estado={estado} />
    </div>
  );
}

const posicionar = (r: Retangulo): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });

function renderizar({ elemento: el }: ElementoNoQuadro, r: Retangulo): ReactNode {
  switch (el.tipo) {
    case "titulo":
      return <h1 className={`${s.titulo} ${s.escrever}`}>{el.conteudo.texto}</h1>;
    case "texto": {
      const itens = el.conteudo.itens ?? (el.conteudo.texto ? [el.conteudo.texto] : []);
      return (
        <ul className={s.texto}>
          {itens.map((t, i) => (
            <li key={i} className={s.escrever} style={{ "--atraso": `${i * 0.45}s` } as CSSProperties}>{t}</li>
          ))}
        </ul>
      );
    }
    case "formula":
      return (
        <div className={s.formulaCaixa}>
          <div className={`${s.formula} ${s.escrever}`} dangerouslySetInnerHTML={{ __html: texParaHtml(el.conteudo.tex) }} />
          {el.conteudo.legenda && <p className={`${s.legenda} ${s.aparecer}`}>{el.conteudo.legenda}</p>}
        </div>
      );
    case "grafico_funcao":
      return <Grafico c={el.conteudo} w={r.w} h={r.h} />;
    case "diagrama":
      return <Diagrama c={el.conteudo} w={r.w} h={r.h} />;
    case "figura":
      return <Figura c={el.conteudo} />;
    default:
      return null;
  }
}

// ---------- Gráfico de função ----------
function Grafico({ c, w, h }: { c: ConteudoGraficoFuncao; w: number; h: number }) {
  const idClip = `clip${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const P = 36;
  const [x0, x1] = c.x ?? [-5, 5];
  let f: (x: number) => number;
  try { f = compilarExpressao(c.expressao); } catch { return <p className={s.erro}>{c.expressao}</p>; }

  const N = 300;
  const amostras = Array.from({ length: N + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / N; return [x, f(x)] as const; });
  let [y0, y1] = c.y ?? faixaY(amostras.map(([, y]) => y));
  if (y0 === y1) { y0 -= 1; y1 += 1; }

  const px = (x: number) => P + ((x - x0) / (x1 - x0)) * (w - 2 * P);
  const topo = P + 12; // espaço para o rótulo da curva
  const py = (y: number) => h - P - ((y - y0) / (y1 - y0)) * (h - P - topo);

  let d = "";
  let caneta = false;
  for (const [x, y] of amostras) {
    const dentro = Number.isFinite(y) && y >= y0 - (y1 - y0) && y <= y1 + (y1 - y0);
    if (!dentro) { caneta = false; continue; }
    d += `${caneta ? "L" : "M"}${px(x).toFixed(1)},${py(Math.max(y0 - 1, Math.min(y1 + 1, y))).toFixed(1)}`;
    caneta = true;
  }

  const eixoX = y0 <= 0 && y1 >= 0 ? py(0) : h - P;
  const eixoY = x0 <= 0 && x1 >= 0 ? px(0) : P;
  const marcasX = marcas(x0, x1);
  const marcasY = marcas(y0, y1);

  return (
    <svg width={w} height={h} className={s.grafico}>
      <defs>
        <clipPath id={idClip}><rect x={P} y={topo} width={w - 2 * P} height={h - P - topo} /></clipPath>
      </defs>
      <g className={s.eixos}>
        <line x1={P} x2={w - P} y1={eixoX} y2={eixoX} />
        <line x1={eixoY} x2={eixoY} y1={topo} y2={h - P} />
        {marcasX.map((m) => m !== 0 && (
          <g key={`x${m}`}><line x1={px(m)} x2={px(m)} y1={eixoX - 4} y2={eixoX + 4} /><text x={px(m)} y={eixoX + 20} textAnchor="middle">{fmt(m)}</text></g>
        ))}
        {marcasY.map((m) => m !== 0 && (
          <g key={`y${m}`}><line x1={eixoY - 4} x2={eixoY + 4} y1={py(m)} y2={py(m)} /><text x={eixoY - 8} y={py(m) + 5} textAnchor="end">{fmt(m)}</text></g>
        ))}
      </g>
      <path d={d} pathLength={1} className={`${s.curva} ${s.traco}`} clipPath={`url(#${idClip})`} />
      {(c.pontos ?? []).map((p, i) => (
        <g key={i} className={s.aparecer} style={{ "--atraso": `${1 + i * 0.25}s` } as CSSProperties}>
          <circle cx={px(p.x)} cy={py(p.y)} r={7} className={s.ponto} />
          {p.rotulo && <text x={px(p.x)} y={py(p.y) - 14} textAnchor="middle" className={s.rotuloPonto}>{p.rotulo}</text>}
        </g>
      ))}
      <text x={w - P} y={16} textAnchor="end" className={`${s.rotuloCurva} ${s.aparecer}`}>{c.rotulo ?? bonita(c.expressao)}</text>
    </svg>
  );
}

function faixaY(ys: number[]): [number, number] {
  const ok = ys.filter(Number.isFinite).sort((a, b) => a - b);
  if (!ok.length) return [-5, 5];
  const lo = ok[Math.floor(ok.length * 0.02)];
  const hi = ok[Math.ceil(ok.length * 0.98) - 1];
  const folga = (hi - lo) * 0.1 || 1;
  return [Math.min(lo - folga, 0), Math.max(hi + folga, 0)];
}

function marcas(a: number, b: number): number[] {
  const bruto = (b - a) / 8;
  const p = Math.pow(10, Math.floor(Math.log10(bruto)));
  const passo = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? p * 10;
  const out: number[] = [];
  for (let v = Math.ceil(a / passo) * passo; v <= b + 1e-9; v += passo) out.push(Number(v.toFixed(6)));
  return out;
}
/** "x^2 - 4" → "x² − 4" para o rótulo. */
const SOBRESCRITO: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const bonita = (e: string) =>
  e.replace(/\^([0-9])/g, (_, d: string) => SOBRESCRITO[d]).replace(/\*/g, "·").replace(/ - /g, " − ");
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace("-", "−").replace(".", ",");

// ---------- Diagrama (fluxo, ciclo, mapa) ----------
function Diagrama({ c, w, h }: { c: ConteudoDiagrama; w: number; h: number }) {
  const n = c.nos.length;
  if (!n) return null;
  const horizontal = w >= h * 1.3;
  const filhos = Math.max(1, n - 1);
  const bw =
    c.forma === "fluxo" ? Math.min(200, horizontal ? (w - 40 * (n - 1)) / n : w - 40)
    : c.forma === "mapa" ? Math.min(190, (w - 16 * (filhos - 1)) / filhos)
    : Math.min(170, w / 2.6);
  const bh = c.forma === "fluxo" && !horizontal ? Math.min(64, (h - 24 * (n - 1)) / n) : 64;

  const pos: Record<string, { x: number; y: number }> = {};
  c.nos.forEach((no, i) => {
    if (c.forma === "fluxo") {
      pos[no.id] = horizontal
        ? { x: bw / 2 + i * ((w - bw) / Math.max(1, n - 1)), y: h / 2 }
        : { x: w / 2, y: bh / 2 + i * ((h - bh) / Math.max(1, n - 1)) };
    } else if (c.forma === "mapa") {
      // árvore: conceito central em cima, ramos numa linha embaixo (cabe em qualquer célula)
      pos[no.id] = i === 0
        ? { x: w / 2, y: bh / 2 + 12 }
        : { x: filhos === 1 ? w / 2 : bw / 2 + (i - 1) * ((w - bw) / (filhos - 1)), y: h - bh / 2 - 12 };
    } else {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const rx = w / 2 - bw / 2 - 4, ry = h / 2 - bh / 2 - 4;
      pos[no.id] = { x: w / 2 + rx * Math.cos(ang), y: h / 2 + ry * Math.sin(ang) };
    }
  });

  const ligacoes: LigacaoDiagrama[] = c.ligacoes ?? (c.forma === "mapa"
    ? c.nos.slice(1).map((no) => ({ de: c.nos[0].id, para: no.id }))
    : c.nos.slice(c.forma === "ciclo" ? 0 : 1).map((no, i) =>
        c.forma === "ciclo" ? { de: no.id, para: c.nos[(i + 1) % n].id } : { de: c.nos[i].id, para: no.id }));

  const caixa = (p: { x: number; y: number }): Retangulo => ({ x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh });

  return (
    <div className={s.diagrama} style={{ width: w, height: h }}>
      <svg width={w} height={h} className={s.camada}>
        <Ponta id="ponta-diag" />
        {ligacoes.map((l, i) => {
          const a = pos[l.de], b = pos[l.para];
          if (!a || !b) return null;
          const [p1, p2] = ligarRetangulos(caixa(a), caixa(b), 6);
          return (
            <g key={i} className={s.aparecer} style={{ "--atraso": `${0.3 + i * 0.25}s` } as CSSProperties}>
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} className={s.ligacao} markerEnd={c.forma === "mapa" ? undefined : "url(#ponta-diag)"} />
              {l.rotulo && <text x={(p1.x + p2.x) / 2} y={(p1.y + p2.y) / 2 - 8} textAnchor="middle" className={s.rotuloSeta}>{l.rotulo}</text>}
            </g>
          );
        })}
      </svg>
      {c.nos.map((no, i) => {
        const r = caixa(pos[no.id]);
        return (
          <div key={no.id} className={`${s.no} ${s.aparecer} ${c.forma === "mapa" && i === 0 ? s.noCentral : ""}`}
            style={{ ...posicionar(r), "--atraso": `${i * 0.25}s` } as CSSProperties}>
            {no.texto}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Figuras (biblioteca de peças) ----------
function Figura({ c }: { c: ConteudoFigura }) {
  return (
    <figure className={s.figura}>
      <svg viewBox="0 0 200 160" className={s.traco}>{peca(c)}</svg>
      {c.legenda && <figcaption className={`${s.legenda} ${s.aparecer}`} style={{ "--atraso": "1s" } as CSSProperties}>{c.legenda}</figcaption>}
    </figure>
  );
}

function peca(c: ConteudoFigura): ReactNode {
  const r = c.rotulos ?? {};
  switch (c.peca) {
    case "celula":
      return (<>
        <ellipse cx={100} cy={80} rx={90} ry={70} pathLength={1} />
        <circle cx={92} cy={76} r={28} pathLength={1} className={s.acento} />
        <circle cx={88} cy={72} r={7} pathLength={1} />
        <ellipse cx={150} cy={60} rx={16} ry={8} pathLength={1} />
        <ellipse cx={140} cy={110} rx={14} ry={7} pathLength={1} />
        <path d="M40 110 q10 -10 20 0 t20 0" pathLength={1} />
        {r.nucleo && <text x={92} y={124} textAnchor="middle">{r.nucleo}</text>}
      </>);
    case "cromossomo":
      return (<>
        <path d="M70 20 Q100 80 70 140" pathLength={1} className={s.acento} />
        <path d="M86 20 Q100 80 86 140" pathLength={1} className={s.acento} />
        <path d="M130 20 Q100 80 130 140" pathLength={1} className={s.acento2} />
        <path d="M114 20 Q100 80 114 140" pathLength={1} className={s.acento2} />
        <circle cx={100} cy={80} r={7} pathLength={1} />
        {r.centromero && <text x={150} y={84}>{r.centromero}</text>}
      </>);
    case "triangulo":
      return (<>
        <path d="M30 140 L170 140 L30 30 Z" pathLength={1} />
        <path d="M30 124 L46 124 L46 140" pathLength={1} />
        <text x={14} y={90} textAnchor="middle">{r.a ?? "a"}</text>
        <text x={100} y={158} textAnchor="middle">{r.b ?? "b"}</text>
        <text x={112} y={78} textAnchor="middle">{r.c ?? "c"}</text>
      </>);
    case "atomo":
      return (<>
        <circle cx={100} cy={80} r={12} pathLength={1} className={s.acento2} />
        <ellipse cx={100} cy={80} rx={80} ry={28} pathLength={1} />
        <ellipse cx={100} cy={80} rx={80} ry={28} pathLength={1} transform="rotate(60 100 80)" />
        <ellipse cx={100} cy={80} rx={80} ry={28} pathLength={1} transform="rotate(-60 100 80)" />
        <circle cx={180} cy={80} r={5} pathLength={1} className={s.acento} />
        <circle cx={60} cy={11} r={5} pathLength={1} className={s.acento} />
      </>);
    case "fracao": {
      const n = Math.max(1, Math.min(12, c.partes ?? 4));
      const k = Math.max(0, Math.min(n, c.pintadas ?? 1));
      return (<>
        {Array.from({ length: n }, (_, i) => {
          const a0 = -Math.PI / 2 + (2 * Math.PI * i) / n, a1 = a0 + (2 * Math.PI) / n;
          const p = (a: number) => `${100 + 70 * Math.cos(a)} ${80 + 70 * Math.sin(a)}`;
          return <path key={i} d={`M100 80 L${p(a0)} A70 70 0 0 1 ${p(a1)} Z`} pathLength={1} className={i < k ? s.pintado : ""} />;
        })}
      </>);
    }
    default:
      return null;
  }
}

// ---------- Setas e destaques (camada por cima de tudo) ----------
function Sobreposicao({ estado }: { estado: EstadoQuadro }) {
  const rect = new Map(estado.elementos.filter((e) => e.area).map((e) => [e.elemento.id, retanguloDaArea(e.area!)]));
  return (
    <svg width={LARGURA} height={ALTURA} className={s.camada}>
      <Ponta id="ponta-seta" />
      {estado.elementos.map(({ elemento: el, ordem }) => {
        if (el.tipo === "seta") {
          const a = rect.get(el.conteudo.de), b = rect.get(el.conteudo.para);
          if (!a || !b) return null;
          const [p1, p2] = ligarRetangulos(encolher(a, 30), encolher(b, 30), 0);
          return (
            <g key={`${el.id}-${ordem}`}>
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} pathLength={1} className={`${s.seta} ${s.traco}`} markerEnd="url(#ponta-seta)" />
              {el.conteudo.rotulo && <text x={(p1.x + p2.x) / 2} y={(p1.y + p2.y) / 2 - 12} textAnchor="middle" className={`${s.rotuloSeta} ${s.aparecer}`}>{el.conteudo.rotulo}</text>}
            </g>
          );
        }
        if (el.tipo === "destaque") {
          const r = rect.get(el.conteudo.alvo);
          if (!r) return null;
          const estilo = el.conteudo.estilo ?? "caixa";
          const k = `${el.id}-${ordem}`;
          if (estilo === "circulo")
            return <ellipse key={k} cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 + 6} ry={r.h / 2 + 6} pathLength={1} className={`${s.destaque} ${s.traco}`} />;
          if (estilo === "sublinhado")
            return <line key={k} x1={r.x + 10} x2={r.x + r.w - 10} y1={r.y + r.h - 4} y2={r.y + r.h - 4} pathLength={1} className={`${s.destaque} ${s.traco}`} />;
          return <rect key={k} x={r.x - 4} y={r.y - 4} width={r.w + 8} height={r.h + 8} rx={14} pathLength={1} className={`${s.destaque} ${s.traco}`} />;
        }
        return null;
      })}
    </svg>
  );
}

function Ponta({ id }: { id: string }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
        <path d="M0 0 L10 5 L0 10 z" className={s.pontaSeta} />
      </marker>
    </defs>
  );
}

const encolher = (r: Retangulo, m: number): Retangulo => ({ x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m });

/** Pontos onde a reta entre os centros de dois retângulos cruza as bordas. */
function ligarRetangulos(a: Retangulo, b: Retangulo, folga: number) {
  const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = cb.x - ca.x, dy = cb.y - ca.y;
  const borda = (r: Retangulo, c: { x: number; y: number }, sinal: number) => {
    const t = Math.min(dx ? (r.w / 2 + folga) / Math.abs(dx) : Infinity, dy ? (r.h / 2 + folga) / Math.abs(dy) : Infinity);
    return { x: c.x + sinal * dx * t, y: c.y + sinal * dy * t };
  };
  return [borda(a, ca, 1), borda(b, cb, -1)] as const;
}
