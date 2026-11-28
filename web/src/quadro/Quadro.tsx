"use client";

import { createElement, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ALTURA, LARGURA, normalizarCaminho, retanguloDaArea, type Retangulo } from "./estado";
import { compilarExpressao } from "./expressao";
import {
  aleatorio,
  caixaMao,
  elipseMao,
  idsEmFoco,
  lacoMao,
  linhaMao,
  manchaMao,
  poligonoMao,
  rotacaoNatural,
  setaMao,
  sublinhadoPincel,
  type Aleatorio,
  type Ponto,
} from "./rabisco";
import { texParaHtml } from "./tex";
import type {
  ConteudoDiagrama,
  ConteudoFigura,
  ConteudoGraficoFuncao,
  ConteudoIlustracao,
  CorIlustracao,
  Elemento,
  ElementoNoQuadro,
  EstadoQuadro,
  EstiloDestaque,
  LigacaoDiagrama,
} from "./tipos";
import { TrechoRedacao, type PropsTrechoRedacao } from "./TrechoRedacao";
import { prefixarIds, propReact, validarSvg, type NoSvg } from "./svg-seguro";
import "./quadro.css";

// Classes de quadro.css (prefixo qd-). CSS global: a regra turbopack "*.css" do next.config desliga os CSS Modules.
const s = new Proxy({} as Record<string, string>, { get: (_, k) => `qd-${String(k)}` });
const cls = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const atraso = (seg: number) => ({ "--atraso": `${seg}s` }) as CSSProperties;

/** Tipos cujo destaque "caixa"/"sublinhado" vai por trás das linhas escritas (marca-texto), não em volta. */
const TIPOS_ESCRITOS = new Set<Elemento["tipo"]>(["titulo", "texto", "formula"]);

/** Cores de aquarela, em rodízio pelos nós e peças. */
const AGUAS = ["azul", "amarelo", "verde", "rosa", "lilas", "laranja"] as const;
const agua = (nome: (typeof AGUAS)[number] | string): CSSProperties => ({ fill: `var(--agua-${nome})` });

/**
 * Respiro dentro de cada célula da grade (a grade da D15 fica intacta): somado à margem de 32 px da grade,
 * o conteúdo fica a ~40 px da borda (área segura do compartilhamento no Meet) e não encosta no vizinho.
 */
const RESPIRO = { x: 14, y: 8 };
const recuar = (r: Retangulo): Retangulo => ({ x: r.x + RESPIRO.x, y: r.y + RESPIRO.y, w: r.w - 2 * RESPIRO.x, h: r.h - 2 * RESPIRO.y });

/** O quadro em 1280×720. Só desenha o estado; quem aplica eventos é a página. */
export function Quadro({ estado }: { estado: EstadoQuadro }) {
  const { preferencias, roteiro } = estado;
  const principais = estado.elementos.filter((e) => e.area !== null);
  const temTitulo = principais.some((e) => e.elemento.tipo === "titulo");

  // destaques agrupados pelo alvo: o desenho do destaque mora junto do elemento destacado
  const destaques = new Map<string, { chave: string; estilo: EstiloDestaque }[]>();
  for (const { elemento: el, ordem } of estado.elementos) {
    if (el.tipo !== "destaque") continue;
    const lista = destaques.get(el.conteudo.alvo) ?? [];
    lista.push({ chave: `${el.id}-${ordem}`, estilo: el.conteudo.estilo ?? "caixa" });
    destaques.set(el.conteudo.alvo, lista);
  }

  // Foco guiado: o alvo do último gesto fica em evidência e os anteriores atenuam um pouco.
  // Só com dois ou mais elementos no corpo (sozinho não há o que guiar) e nunca com menos estímulo.
  const corpo = principais.filter((e) => e.elemento.tipo !== "titulo").length;
  const foco = !preferencias.menos_estimulo && corpo >= 2 ? idsEmFoco(estado.elementos) : new Set<string>();
  const estadoFoco = (id: string) => (foco.size === 0 ? undefined : foco.has(id) ? "ativo" : "anterior");

  const classes = cls(
    s.quadro,
    preferencias.menos_estimulo && s.menosEstimulo,
    preferencias.texto_ampliado && s.ampliado,
    roteiro && s.comRoteiro,
  );

  return (
    <div className={classes} style={{ width: LARGURA, height: ALTURA }} data-quadro>
      {temTitulo && <Cabecalho />}
      {principais.map((e) => {
        const el = e.elemento;
        const r = recuar(retanguloDaArea(e.area!));
        const meus = destaques.get(el.id) ?? [];
        const escrito = TIPOS_ESCRITOS.has(el.tipo);
        const marcas = new Set(escrito ? meus.map((d) => d.estilo).filter((x) => x !== "circulo") : []);
        const contornos = meus.filter((d) => !escrito || d.estilo === "circulo");
        const rot = rotacaoNatural(el.id, el.tipo === "titulo" ? 0.4 : 0.9);
        return (
          // Ilustração progressiva: o mesmo id cresce no lugar, sem remontar (remontar refazia o fade do desenho inteiro e piscava).
          <div key={el.tipo === "ilustracao" ? el.id : `${el.id}-${e.ordem}`} className={s.celula} style={posicionar(r)}
            data-id={el.id} data-tipo={el.tipo} data-foco={el.tipo === "titulo" ? undefined : estadoFoco(el.id)}>
            <div className={s.conteudo} style={{ "--rot": `${rot}deg` } as CSSProperties}>
              {renderizar(e, r, marcas)}
              {contornos.map((d) => <Contorno key={d.chave} semente={d.chave} estilo={d.estilo} />)}
            </div>
          </div>
        );
      })}
      {roteiro && (
        <ol className={s.roteiro}>
          {roteiro.passos.map((p, i) => (
            <li key={p} className={i === roteiro.atual ? s.passoAtual : i < roteiro.atual ? s.passoFeito : ""}
              style={{ "--rot": `${rotacaoNatural(`passo-${p}`, 2)}deg` } as CSSProperties}>
              {p}
            </li>
          ))}
        </ol>
      )}
      <Setas estado={estado} estadoFoco={estadoFoco} />
    </div>
  );
}

const posicionar = (r: Retangulo): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });

/** Fio de cabeçalho a lápis entre o título e o corpo (hierarquia editorial). Só existe quando há título. */
function Cabecalho() {
  const topo = retanguloDaArea("topo");
  const y = topo.y + topo.h + 8;
  return (
    <svg width={LARGURA} height={ALTURA} className={cls(s.camada, s.cabecalho)} aria-hidden>
      <path d={linhaMao(topo.x + RESPIRO.x, y, topo.x + topo.w - RESPIRO.x, y, aleatorio("cabecalho"), 0.3)}
        pathLength={1} className={s.traco} style={atraso(0.5)} />
    </svg>
  );
}

/** Classes de marca-texto/sublinhado aplicadas às linhas escritas do elemento destacado. */
const classeMarca = (marcas: Set<EstiloDestaque>) =>
  cls(s.linha, marcas.has("caixa") && s.marcado, marcas.has("sublinhado") && s.sublinhado);

function renderizar({ elemento: el }: ElementoNoQuadro, r: Retangulo, marcas: Set<EstiloDestaque>): ReactNode {
  switch (el.tipo) {
    case "titulo":
      return (
        <h1 className={cls(s.titulo, s.escrever)}>
          <span className={cls(s.sublinhaTitulo, classeMarca(marcas))}>{el.conteudo.texto}</span>
        </h1>
      );
    case "texto": {
      if ("grifo" in el.conteudo) return <TrechoRedacao {...(el.conteudo as unknown as PropsTrechoRedacao)} />;
      const itens = el.conteudo.itens ?? (el.conteudo.texto ? [el.conteudo.texto] : []);
      return (
        <ul className={s.texto}>
          {itens.map((t, i) => (
            <li key={i} className={s.escrever} style={atraso(i * 0.55)}>
              <span className={classeMarca(marcas)}>{t}</span>
            </li>
          ))}
        </ul>
      );
    }
    case "formula":
      return (
        <div className={s.formulaCaixa}>
          <div className={cls(s.formula, s.escrever)}>
            <span className={classeMarca(marcas)} dangerouslySetInnerHTML={{ __html: texParaHtml(el.conteudo.tex) }} />
          </div>
          {el.conteudo.legenda && <p className={cls(s.legenda, s.aparecer)} style={atraso(0.9)}>{el.conteudo.legenda}</p>}
        </div>
      );
    case "grafico_funcao":
      return <Grafico id={el.id} c={el.conteudo} w={r.w} h={r.h} />;
    case "diagrama":
      return <Diagrama id={el.id} c={el.conteudo} w={r.w} h={r.h} />;
    case "figura":
      return <Figura id={el.id} c={el.conteudo} />;
    case "ilustracao":
      return el.conteudo.svg ? <IlustracaoSvg c={el.conteudo} id={el.id} /> : <Ilustracao c={el.conteudo} w={r.w} h={r.h} />;
    default:
      return null;
  }
}

/** Tamanho em px da própria caixa (clientWidth ignora transform: o quadro pode estar escalado no slide). */
function useTamanho<T extends Element>() {
  const ref = useRef<T>(null);
  const [tam, setTam] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const no = ref.current;
    if (!no) return;
    const medir = () => {
      const w = Math.round(no.clientWidth), h = Math.round(no.clientHeight);
      setTam((t) => (t && t[0] === w && t[1] === h ? t : [w, h]));
    };
    medir();
    // a letra manuscrita chega depois (display: block): a caixa muda de tamanho quando a fonte carrega
    const obs = new ResizeObserver(medir);
    obs.observe(no);
    return () => obs.disconnect();
  }, []);
  return [ref, tam] as const;
}

// ---------- Destaques em volta do elemento (laço de caneta, cartão marca-texto, sublinhado de pincel) ----------
// Desenhados em px depois de medir a caixa: o traço não estica e o stroke-dashoffset funciona
// (pathLength junto de non-scaling-stroke corta o traço pela metade no Chrome).
function Contorno({ semente: sem, estilo }: { semente: string; estilo: EstiloDestaque }) {
  const [ref, tam] = useTamanho<SVGSVGElement>();
  let desenho: ReactNode = null;
  if (tam && tam[0] > 8 && tam[1] > 8) {
    const [w, h] = tam;
    const r = aleatorio(sem);
    desenho =
      estilo === "circulo" ? (
        <path d={lacoMao(w / 2, h / 2, w / 2 - 4, h / 2 - 4, r, 1.1)} pathLength={1} className={cls(s.laco, s.traco)} />
      ) : estilo === "sublinhado" ? (
        <path d={sublinhadoPincel(6, w - 6, h / 2, Math.min(9, h * 0.6), r)} className={s.pincel} />
      ) : (
        <>
          <path d={caixaMao(3, 3, w - 6, h - 6, r, 6)} className={cls(s.cartao, s.aparecer)} />
          <path d={caixaMao(4, 4, w - 8, h - 8, r, 6)} pathLength={1} className={cls(s.cartaoBorda, s.traco)} style={atraso(0.15)} />
        </>
      );
  }
  return (
    <svg ref={ref} className={cls(s.contorno, s[`contorno_${estilo}`], estilo === "sublinhado" && s.escrever)}
      viewBox={tam ? `0 0 ${tam[0]} ${tam[1]}` : undefined} aria-hidden>
      {desenho}
    </svg>
  );
}

// ---------- Gráfico de função ----------
function Grafico({ id, c, w, h }: { id: string; c: ConteudoGraficoFuncao; w: number; h: number }) {
  const idClip = `clip${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const P = 44;
  const [x0, x1] = c.x ?? [-5, 5];
  let f: (x: number) => number;
  try { f = compilarExpressao(c.expressao); } catch { return <p className={s.erro}>{c.expressao}</p>; }
  const r = aleatorio(`graf:${id}`);

  const N = 300;
  const amostras = Array.from({ length: N + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / N; return [x, f(x)] as const; });
  let [y0, y1] = c.y ?? faixaY(amostras.map(([, y]) => y));
  if (y0 === y1) { y0 -= 1; y1 += 1; }

  const px = (x: number) => P + ((x - x0) / (x1 - x0)) * (w - 2 * P);
  const topo = P + 4; // espaço para o rótulo da curva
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
  const fimX = w - P + 14, fimY = topo - 14;

  return (
    <svg width={w} height={h} className={s.grafico}>
      <defs>
        <clipPath id={idClip}><rect x={P} y={topo} width={w - 2 * P} height={h - P - topo} /></clipPath>
      </defs>
      <g className={cls(s.eixos, s.traco)}>
        <path d={linhaMao(P - 10, eixoX, fimX, eixoX, r, 0.4)} pathLength={1} />
        <path d={linhaMao(eixoY, h - P + 10, eixoY, fimY, r, 0.4)} pathLength={1} />
        <path d={`M${fimX - 12},${eixoX - 7} L${fimX},${eixoX} L${fimX - 12},${eixoX + 7}`} pathLength={1} />
        <path d={`M${eixoY - 7},${fimY + 12} L${eixoY},${fimY} L${eixoY + 7},${fimY + 12}`} pathLength={1} />
      </g>
      <g className={cls(s.marcasEixo, s.aparecer)} style={atraso(0.6)}>
        {marcasX.map((m) => m !== 0 && (
          <g key={`x${m}`}><line x1={px(m)} x2={px(m)} y1={eixoX - 5} y2={eixoX + 5} /><text x={px(m)} y={eixoX + 26} textAnchor="middle">{fmt(m)}</text></g>
        ))}
        {marcasY.map((m) => m !== 0 && (
          <g key={`y${m}`}><line x1={eixoY - 5} x2={eixoY + 5} y1={py(m)} y2={py(m)} /><text x={eixoY - 11} y={py(m) + 7} textAnchor="end">{fmt(m)}</text></g>
        ))}
      </g>
      <path d={d} pathLength={1} className={cls(s.curva, s.traco)} style={atraso(0.4)} clipPath={`url(#${idClip})`} />
      {(c.pontos ?? []).map((p, i) => {
        const cx = px(p.x), cy = py(p.y);
        return (
          <g key={i} className={s.aparecer} style={atraso(1.4 + i * 0.3)}>
            <path d={manchaMao(cx, cy, 9, 9, aleatorio(`pt:${id}:${i}`))} className={s.ponto} />
            {p.rotulo && <text x={cx} y={cy - 18} textAnchor="middle" className={s.rotuloPonto}>{p.rotulo}</text>}
          </g>
        );
      })}
      <text x={w - P} y={topo + 8} textAnchor="end" className={cls(s.rotuloCurva, s.aparecer)} style={atraso(1.2)}>{c.rotulo ?? bonita(c.expressao)}</text>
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
  const bruto = (b - a) / 6;
  const p = Math.pow(10, Math.floor(Math.log10(bruto)));
  const passo = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? p * 10;
  const out: number[] = [];
  // teto de marcas: faixa enorme e deslocada (1e20 a 1e20+10) faz `v += passo` não andar e trava a aba
  for (let v = Math.ceil(a / passo) * passo; v <= b + 1e-9 && out.length < 40; v += passo) out.push(Number(v.toFixed(6)));
  return out;
}
/** "x^2 - 4" → "x² − 4" para o rótulo. */
const SOBRESCRITO: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const bonita = (e: string) =>
  e.replace(/\^([0-9])/g, (_, d: string) => SOBRESCRITO[d]).replace(/\*/g, "·").replace(/ - /g, " − ");
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace("-", "−").replace(".", ",");

// ---------- Diagrama (fluxo, ciclo, mapa) ----------
function Diagrama({ id, c, w, h }: { id: string; c: ConteudoDiagrama; w: number; h: number }) {
  const n = c.nos.length;
  if (!n) return null;
  const horizontal = w >= h * 1.3;
  const filhos = Math.max(1, n - 1);
  const bw =
    c.forma === "fluxo" ? Math.min(230, horizontal ? (w - 56 * (n - 1)) / n : w - 40)
    : c.forma === "mapa" ? Math.min(200, (w - 18 * (filhos - 1)) / filhos)
    : Math.min(150, w / 2.9);
  const bh = c.forma === "fluxo" && !horizontal ? Math.min(74, (h - 28 * (n - 1)) / n) : c.forma === "ciclo" ? 54 : 70;

  const pos: Record<string, { x: number; y: number }> = {};
  c.nos.forEach((no, i) => {
    if (c.forma === "fluxo") {
      pos[no.id] = horizontal
        ? { x: bw / 2 + i * ((w - bw) / Math.max(1, n - 1)), y: h / 2 }
        : { x: w / 2, y: bh / 2 + i * ((h - bh) / Math.max(1, n - 1)) };
    } else if (c.forma === "mapa") {
      // árvore: conceito central em cima, ramos numa linha embaixo (cabe em qualquer célula)
      pos[no.id] = i === 0
        ? { x: w / 2, y: bh / 2 + 10 }
        : { x: filhos === 1 ? w / 2 : bw / 2 + (i - 1) * ((w - bw) / (filhos - 1)), y: h - bh / 2 - 10 };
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
  const centro: Ponto = [w / 2, h / 2];

  return (
    <div className={s.diagrama} style={{ width: w, height: h }}>
      <svg width={w} height={h} className={s.camada}>
        {/* nós: aguada em duas demãos (a segunda menor, deslocada: a cor "acumula" como aquarela) + contorno esboçado */}
        {c.nos.map((no, i) => {
          const p = pos[no.id];
          const r = aleatorio(`no:${id}:${no.id}`);
          const central = c.forma === "mapa" && i === 0;
          const cor = central ? "amarelo" : AGUAS[i % AGUAS.length];
          return (
            <g key={no.id}>
              <g className={s.aparecer} style={atraso(0.2 + i * 0.3)}>
                <path d={manchaMao(p.x + 3, p.y + 3, bw / 2 - 2, bh / 2 - 3, r)} className={s.agua} style={agua(cor)} />
                <path d={manchaMao(p.x - bw * 0.08, p.y + 1, bw * 0.3, bh * 0.28, r)} className={s.aguaDemao} style={agua(cor)} />
              </g>
              <path d={caixaMao(p.x - bw / 2, p.y - bh / 2, bw, bh, r)} pathLength={1}
                className={cls(s.contornoNo, central && s.contornoCentral, s.traco)} style={atraso(i * 0.3)} />
            </g>
          );
        })}
        {ligacoes.map((l, i) => {
          const a = pos[l.de], b = pos[l.para];
          if (!a || !b) return null;
          const [p1, p2] = ligarRetangulos(caixa(a), caixa(b), 8);
          const r = aleatorio(`lig:${id}:${i}`);
          const meio: Ponto = [(p1.x + p2.x) / 2, (p1.y + p2.y) / 2];
          const inicio = 0.5 + n * 0.3 + i * 0.3;
          const espera = atraso(inicio);
          if (c.forma === "mapa") {
            return (
              <g key={i} className={s.traco} style={espera}>
                <path d={linhaMao(p1.x, p1.y, p2.x, p2.y, r, 2)} pathLength={1} className={s.ligacao} />
                {l.rotulo && <text x={meio[0]} y={meio[1] - 10} textAnchor="middle" className={s.rotuloSeta}>{l.rotulo}</text>}
              </g>
            );
          }
          // no ciclo a curva abre para fora do centro; no fluxo, quase reta
          const dx = p2.x - p1.x, dy = p2.y - p1.y;
          const lado = c.forma === "ciclo" ? (Math.sign(-dy * (meio[0] - centro[0]) + dx * (meio[1] - centro[1])) || 1) : undefined;
          const seta = setaMao([p1.x, p1.y], [p2.x, p2.y], r, c.forma === "ciclo" ? 0.22 : 0.08, lado, 4.2);
          return (
            <g key={i}>
              <g className={s.traco} style={espera}>
                <path d={seta.corpo} pathLength={1} className={s.ligacao} />
                <path d={seta.ponta} pathLength={1} className={s.ligacao} />
              </g>
              <path d={seta.tinta} className={cls(s.tinta, s.aparecer)} style={atraso(inicio + 0.75)} />
              {l.rotulo && <text x={seta.meio[0]} y={seta.meio[1] - 10} textAnchor="middle" className={cls(s.rotuloSeta, s.aparecer)} style={espera}>{l.rotulo}</text>}
            </g>
          );
        })}
      </svg>
      {c.nos.map((no, i) => (
        <div key={no.id} className={cls(s.no, s.aparecer, c.forma === "mapa" && i === 0 && s.noCentral)}
          style={{ ...posicionar(caixa(pos[no.id])), ...atraso(0.15 + i * 0.3) }}>
          {no.texto}
        </div>
      ))}
    </div>
  );
}

// ---------- Figuras (biblioteca de peças em esboço com aquarela) ----------
function Figura({ id, c }: { id: string; c: ConteudoFigura }) {
  const r = aleatorio(`fig:${id}:${c.peca}`);
  const { aguas, tracos, chamadas } = peca(c, r);
  return (
    <figure className={s.figura}>
      <svg viewBox="0 0 260 170" className={s.desenhoFigura}>
        <g className={s.aparecer} style={atraso(0.7)}>{aguas}</g>
        <g className={s.traco}>{tracos}</g>
        <g className={s.aparecer} style={atraso(1.3)}>{chamadas}</g>
      </svg>
      {c.legenda && <figcaption className={cls(s.legenda, s.aparecer)} style={atraso(1.1)}>{c.legenda}</figcaption>}
    </figure>
  );
}

/** Rótulo manuscrito ligado à parte por uma linha de chamada. */
function chamada(chave: string, rotulo: string | undefined, alvo: Ponto, texto: Ponto, r: Aleatorio): ReactNode {
  if (!rotulo) return null;
  const esquerda = texto[0] < alvo[0];
  const inicio: Ponto = [texto[0] + (esquerda ? 4 : -4), texto[1] - 5];
  return (
    <g key={chave} className={s.chamada}>
      <path d={linhaMao(inicio[0], inicio[1], alvo[0], alvo[1], r, 1.5)} />
      <circle cx={alvo[0]} cy={alvo[1]} r={2.6} />
      <text x={texto[0]} y={texto[1]} textAnchor={esquerda ? "end" : "start"}>{rotulo}</text>
    </g>
  );
}

function peca(c: ConteudoFigura, r: Aleatorio): { aguas: ReactNode; tracos: ReactNode; chamadas: ReactNode } {
  const rot = c.rotulos ?? {};
  const t = (d: string, k: string | number, classe?: string) => <path key={k} d={d} pathLength={1} className={classe} />;
  switch (c.peca) {
    case "celula":
      return {
        aguas: (<>
          <path d={manchaMao(132, 88, 76, 60, r)} className={s.agua} style={agua("verde")} />
          <path d={manchaMao(120, 79, 23, 22, r)} className={s.agua} style={agua("lilas")} />
          <path d={manchaMao(176, 60, 15, 8, r)} className={s.agua} style={agua("laranja")} />
          <path d={manchaMao(166, 114, 13, 7, r)} className={s.agua} style={agua("laranja")} />
        </>),
        tracos: (<>
          {t(elipseMao(130, 85, 78, 62, r, 1.04), "m")}
          {t(elipseMao(118, 77, 25, 23, r, 1.06), "n", s.tintaAzul)}
          {t(elipseMao(114, 73, 6, 6, r, 1.1), "nl")}
          {t(elipseMao(176, 58, 16, 8, r, 1.05), "mt1")}
          {t("M164 58 q4 -5 8 0 t8 0 t8 0", "mt1i")}
          {t(elipseMao(166, 112, 14, 7, r, 1.05), "mt2")}
          {t("M78 112 q8 -10 16 0 t16 0 t16 0", "re")}
        </>),
        chamadas: (<>
          {chamada("nucleo", rot.nucleo, [112, 70], [44, 34], r)}
          {chamada("membrana", rot.membrana, [64, 116], [44, 154], r)}
          {chamada("mitocondria", rot.mitocondria, [186, 56], [218, 34], r)}
          {chamada("citoplasma", rot.citoplasma, [150, 128], [218, 156], r)}
        </>),
      };
    case "cromossomo":
      return {
        aguas: (<>
          <path d="M104 24 Q132 85 104 146" className={s.aguaTraco} style={{ stroke: "var(--agua-azul)" }} />
          <path d="M156 24 Q128 85 156 146" className={s.aguaTraco} style={{ stroke: "var(--agua-azul)" }} />
          <path d={manchaMao(130, 85, 9, 9, r)} className={s.agua} style={agua("laranja")} />
        </>),
        tracos: (<>
          {t("M95 24 Q125 85 95 146", "a1", s.tintaAzul)}
          {t("M113 24 Q139 85 113 146", "a2", s.tintaAzul)}
          {t("M147 24 Q121 85 147 146", "b1", s.tintaAzul)}
          {t("M165 24 Q135 85 165 146", "b2", s.tintaAzul)}
          {t("M95 24 Q104 16 113 24 M147 24 Q156 16 165 24 M95 146 Q104 154 113 146 M147 146 Q156 154 165 146", "pontas", s.tintaAzul)}
          {t(elipseMao(130, 85, 8, 8, r, 1.1), "c")}
        </>),
        chamadas: (<>
          {chamada("centromero", rot.centromero, [138, 86], [204, 92], r)}
          {chamada("cromatide", rot.cromatide, [100, 40], [56, 30], r)}
        </>),
      };
    case "triangulo":
      return {
        aguas: <path d="M64 146 L206 146 L64 34 Z" className={s.agua} style={agua("azul")} />,
        tracos: (<>
          {t(poligonoMao([[60, 150], [210, 150], [60, 30]], r, true, 5), "tri")}
          {t("M60 132 L78 132 L78 150", "reto", s.tintaVermelha)}
        </>),
        chamadas: (<>
          <text x={46} y={96} textAnchor="end" className={s.medida}>{rot.a ?? "a"}</text>
          <text x={135} y={170} textAnchor="middle" className={s.medida}>{rot.b ?? "b"}</text>
          <text x={146} y={82} textAnchor="start" className={s.medida}>{rot.c ?? "c"}</text>
        </>),
      };
    case "atomo": {
      // elétrons: um ponto em cada órbita (elipse 92×30 girada 0°, 60°, −60°)
      const eletron = (graus: number, fase: number): Ponto => {
        const g = (graus * Math.PI) / 180;
        const ex = 92 * Math.cos(fase), ey = 30 * Math.sin(fase);
        return [130 + ex * Math.cos(g) - ey * Math.sin(g), 85 + ex * Math.sin(g) + ey * Math.cos(g)];
      };
      const es: Ponto[] = [eletron(0, 0), eletron(60, Math.PI * 0.9), eletron(-60, Math.PI * 1.6)];
      return {
        aguas: (<>
          <path d={manchaMao(130, 85, 16, 15, r)} className={s.agua} style={agua("laranja")} />
          {es.map(([x, y], i) => <path key={i} d={manchaMao(x, y, 7, 7, r)} className={s.agua} style={agua("azul")} />)}
        </>),
        tracos: (<>
          {t(elipseMao(130, 85, 92, 30, r, 1.03), "o1")}
          <g transform="rotate(60 130 85)">{t(elipseMao(130, 85, 92, 30, r, 1.03), "o2")}</g>
          <g transform="rotate(-60 130 85)">{t(elipseMao(130, 85, 92, 30, r, 1.03), "o3")}</g>
          {t(elipseMao(130, 85, 14, 13, r, 1.1), "nu", s.tintaVermelha)}
          {es.map(([x, y], i) => t(elipseMao(x, y, 6, 6, r, 1.1), `e${i}`, s.tintaAzul))}
        </>),
        chamadas: (<>
          {chamada("nucleo", rot.nucleo, [138, 92], [214, 160], r)}
          {chamada("eletron", rot.eletron, es[0], [236, 52], r)}
        </>),
      };
    }
    case "fracao": {
      const n = Math.max(1, Math.min(12, c.partes ?? 4));
      const k = Math.max(0, Math.min(n, c.pintadas ?? 1));
      const R = 70;
      const ponto = (a: number): Ponto => [130 + R * Math.cos(a), 85 + R * Math.sin(a)];
      const ang = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
      return {
        aguas: (<>
          {Array.from({ length: k }, (_, i) => {
            const [ax, ay] = ponto(ang(i)), [bx, by] = ponto(ang(i + 1));
            const grande = 2 * Math.PI / n > Math.PI ? 1 : 0;
            return <path key={i} d={`M130 85 L${ax} ${ay} A${R} ${R} 0 ${grande} 1 ${bx} ${by} Z`} className={s.agua}
              style={agua("amarelo")} />;
          })}
        </>),
        tracos: (<>
          {t(elipseMao(130, 85, R, R, r, 1.04), "borda")}
          {n > 1 && Array.from({ length: n }, (_, i) => { const [x, y] = ponto(ang(i)); return t(linhaMao(130, 85, x, y, r, 0.6), `raio${i}`); })}
        </>),
        chamadas: null,
      };
    }
    default:
      return { aguas: null, tracos: null, chamadas: null };
  }
}

// ---------- Ilustração contextual (formas simples, 0..100) ----------
// Defesa em profundidade: o desenho-slide aplica elementos sem passar pelo validarEvento. Aqui só entram números
// (cortados em 0..100) no atributo `d`, texto como filho do React (escapado) e cor por lista fechada.
const CORES: Record<CorIlustracao, string> = {
  tinta: s.iluTinta, azul: s.iluAzul, verde: s.iluVerde, vermelho: s.iluVermelho, amarelo: s.iluAmarelo, rosa: s.iluRosa,
};
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : null);

function caminho(pontos: unknown): string {
  if (!Array.isArray(pontos)) return "";
  const ok = pontos.slice(0, 48).flatMap((p) => {
    const x = Array.isArray(p) ? num(p[0]) : null, y = Array.isArray(p) ? num(p[1]) : null;
    return x === null || y === null ? [] : [`${x.toFixed(1)},${y.toFixed(1)}`];
  });
  return ok.length < 2 ? "" : `M${ok.join(" L")}`;
}

/** Círculo em quatro Béziers cúbicas (k = 0,5523). */
function circuloEmCurvas(x: number, y: number, r: number): string {
  const k = 0.5523 * r;
  const f = (n: number) => n.toFixed(1);
  return `M${f(x)},${f(y - r)} C${f(x + k)},${f(y - r)} ${f(x + r)},${f(y - k)} ${f(x + r)},${f(y)}`
    + ` C${f(x + r)},${f(y + k)} ${f(x + k)},${f(y + r)} ${f(x)},${f(y + r)}`
    + ` C${f(x - k)},${f(y + r)} ${f(x - r)},${f(y + k)} ${f(x - r)},${f(y)}`
    + ` C${f(x - r)},${f(y - k)} ${f(x - k)},${f(y - r)} ${f(x)},${f(y - r)} Z`;
}

/** Preenchimento claro da paleta (aquarela por baixo do traço). */
const PREENCHER: Record<CorIlustracao, string> = {
  tinta: "#2b282322", azul: "#3d6fd644", verde: "#3a9a5b44", vermelho: "#d04a3a40", amarelo: "#e8b83a55", rosa: "#e37aa050",
};

/** Árvore segura → elementos React (texto como filho, escapado; atributos só da lista de svg-seguro). */
function desenharNo(no: NoSvg, chave: string): ReactNode {
  const [tag, atrs, ...filhos] = no;
  const props: Record<string, string> = {};
  for (const [k, v] of Object.entries(atrs)) props[propReact(k)] = v;
  return createElement(tag, { key: chave, ...props }, ...filhos.map((f, i) => (typeof f === "string" ? f : desenharNo(f, `${chave}.${i}`))));
}

function IlustracaoSvg({ c, id }: { c: ConteudoIlustracao; id: string }) {
  const svg = c.svg ? validarSvg(c.svg) : null;
  if (!svg) return null;
  const [, atrs, ...filhos] = prefixarIds(svg, `ilu-${id.replace(/[^\w-]/g, "")}`);
  const descricao = typeof c.descricao === "string" ? c.descricao.slice(0, 120) : "";
  return (
    <figure className={s.figura}>
      <svg viewBox={atrs.viewBox ?? "0 0 400 300"} preserveAspectRatio="xMidYMid meet" className={s.desenhoSvg} role="img" aria-label={descricao || "ilustração"}>
        {filhos.map((f, i) => (typeof f === "string" ? null : desenharNo(f, String(i))))}
      </svg>
      <figcaption className={s.legenda}>{descricao}</figcaption>
    </figure>
  );
}

function Ilustracao({ c, w, h }: { c: ConteudoIlustracao; w: number; h: number }) {
  const formas = Array.isArray(c.formas) ? c.formas.slice(0, 40) : [];
  const descricao = typeof c.descricao === "string" ? c.descricao.slice(0, 120) : "";
  // Lado em px conhecido: o traço vai em unidades do viewBox (--traco-ilu = 2,6 px na tela), sem
  // non-scaling-stroke, que junto de pathLength corta o traço no Chrome. Sobra lugar para a legenda embaixo.
  const lado = Math.max(40, Math.min(w, h * (descricao ? 0.8 : 0.96)));
  const classe = (f: { cor?: unknown }) => CORES[f.cor as CorIlustracao] ?? s.iluTinta;
  const fundo = (f: { preenchimento?: unknown }) => {
    const cor = PREENCHER[f.preenchimento as CorIlustracao];
    return cor ? { fill: cor } : undefined;
  };
  return (
    <figure className={s.figura}>
      <svg viewBox="0 0 100 100" width={lado} height={lado} className={s.desenhoIlustracao} role="img" aria-label={descricao || "ilustração"}
        style={{ "--traco-ilu": (2.6 * 100) / lado } as CSSProperties}>
        <g className={s.traco}>
          {formas.map((f, i) => {
            const estilo = { ...atraso(i * 0.08), ...fundo(f as { preenchimento?: unknown }) };
            if (f?.tipo === "linha") {
              const d = caminho(f.pontos);
              return d ? <path key={i} d={f.fechada ? `${d} Z` : d} pathLength={1} className={classe(f)} style={estilo} /> : null;
            }
            if (f?.tipo === "caminho") {
              const d = normalizarCaminho(f.d);
              return d ? <path key={i} d={d} pathLength={1} className={classe(f)} style={estilo} /> : null;
            }
            if (f?.tipo === "circulo") {
              const x = num(f.x), y = num(f.y), r = num(f.r);
              return x !== null && y !== null && r !== null && r > 0 ? (
                // círculo como quatro curvas: o traço e o preenchimento seguem o mesmo caminho das outras formas
                <path key={i} d={circuloEmCurvas(x, y, Math.min(r, 50))} pathLength={1} className={classe(f)} style={estilo} />
              ) : null;
            }
            return null;
          })}
        </g>
        {formas.map((f, i) => {
          if (f?.tipo !== "rotulo" || typeof f.texto !== "string") return null;
          const x = num(f.x), y = num(f.y);
          if (x === null || y === null) return null;
          return <text key={i} x={x} y={y} textAnchor="middle" className={cls(s.rotuloIlustracao, s.aparecer)}
            style={atraso(0.6 + i * 0.05)}>{f.texto.slice(0, 40)}</text>;
        })}
      </svg>
      {descricao && <figcaption className={cls(s.legenda, s.aparecer)} style={atraso(0.9)}>{descricao}</figcaption>}
    </figure>
  );
}

// ---------- Setas entre elementos (camada por cima de tudo) ----------
function Setas({ estado, estadoFoco }: { estado: EstadoQuadro; estadoFoco: (id: string) => string | undefined }) {
  const rect = new Map(estado.elementos.filter((e) => e.area).map((e) => [e.elemento.id, retanguloDaArea(e.area!)]));
  return (
    <svg width={LARGURA} height={ALTURA} className={s.camada}>
      {estado.elementos.map(({ elemento: el, ordem }) => {
        if (el.tipo !== "seta") return null;
        const a = rect.get(el.conteudo.de), b = rect.get(el.conteudo.para);
        if (!a || !b) return null;
        const [p1, p2] = ligarRetangulos(encolher(a, 36), encolher(b, 36), 0);
        const seta = setaMao([p1.x, p1.y], [p2.x, p2.y], aleatorio(`seta:${el.id}`), 0.16);
        return (
          <g key={`${el.id}-${ordem}`} className={s.grupoSeta} data-foco={estadoFoco(el.id)}>
            {/* linha-guia fina sendo traçada; depois a tinta da pena "enche" o traço (só opacidade) */}
            <g className={s.traco}>
              <path d={seta.corpo} pathLength={1} className={s.seta} />
              <path d={seta.ponta} pathLength={1} className={s.seta} style={atraso(0.8)} />
            </g>
            <path d={seta.tinta} className={cls(s.tinta, s.aparecer)} style={atraso(1.05)} />
            {el.conteudo.rotulo && (
              <text x={seta.meio[0]} y={seta.meio[1] - 14} textAnchor="middle" className={cls(s.rotuloSeta, s.aparecer)} style={atraso(0.6)}>
                {el.conteudo.rotulo}
              </text>
            )}
          </g>
        );
      })}
    </svg>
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
