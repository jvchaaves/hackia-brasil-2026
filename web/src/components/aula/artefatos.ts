// T16 · Parsers tolerantes do `conteudo` dos artefatos em `aula_artefatos`
// (tipos da D08: topicos | resumo | exercicios | slides | pontos_de_atencao).
// O formato de referência é o que o pós-aula (T13, src/ia/pos-aula.ts) grava:
//   topicos            { topicos: [{titulo, descricao, instante_ms, fala:{quem,texto}}] }
//   resumo             { titulo, texto, capitulo }
//   exercicios         { exercicios: [{numero, tipo, enunciado, alternativas[], gabarito, explicacao, duvida_relacionada}] }
//   slides             { slides: [{titulo, html, desenhos[]}], elementos: [{id,tipo,conteudo}] }
//   pontos_de_atencao  { pontos: [{ponto, motivo, sugestao_proxima_aula}] }
// Os normalizadores aceitam variações (array direto, chave alternativa, campo
// com outro nome) para não quebrar a tela se o produtor mudar um detalhe.
// Sem "use client": roda no servidor e pode ser importado por componentes client.

export interface Fala {
  quem: string; // "aluno" | "tutor" (D08)
  texto: string;
  instante_ms: number | null;
}

export interface Topico {
  titulo: string;
  descricao: string;
  instante_ms: number | null;
  fala: { quem: string; texto: string } | null;
}

export interface Resumo {
  titulo: string;
  texto: string;
  capitulo: string | null;
}

export interface Questao {
  numero: number;
  tipo: "multipla_escolha" | "aberta";
  enunciado: string;
  alternativas: string[];
  gabarito: string;
  explicacao: string;
  duvida_relacionada: string | null;
}

export interface Slide {
  titulo: string;
  html: string;
}

export interface ElementoQuadro {
  id: string;
  tipo: string;
  conteudo: string;
}

export interface Slides {
  slides: Slide[];
  elementos: ElementoQuadro[];
}

export interface PontoAtencao {
  ponto: string;
  motivo: string;
  sugestao_proxima_aula: string;
}

export type TipoArtefato =
  | "topicos"
  | "resumo"
  | "exercicios"
  | "slides"
  | "pontos_de_atencao";

function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Pega a primeira chave presente entre as alternativas. */
function chave(o: Record<string, unknown>, ...ks: string[]): unknown {
  for (const k of ks) if (o[k] !== undefined) return o[k];
  return undefined;
}

function lista(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  const o = obj(v);
  if (o) {
    for (const k of ["items", "lista", "itens"]) {
      if (Array.isArray(o[k])) return o[k] as unknown[];
    }
  }
  return [];
}

export function normalizarTopicos(conteudo: unknown): Topico[] {
  const o = obj(conteudo);
  const bruta = Array.isArray(conteudo)
    ? conteudo
    : lista(chave(o ?? {}, "topicos", "items", "lista"));
  const topicos: Topico[] = [];
  for (const t of bruta) {
    const to = obj(t);
    if (!to) {
      // tópico solto como string
      if (typeof t === "string" && t.trim())
        topicos.push({ titulo: t.trim(), descricao: "", instante_ms: null, fala: null });
      continue;
    }
    const titulo = str(chave(to, "titulo", "topico", "titulo_topico", "nome")).trim();
    const descricao = str(chave(to, "descricao", "texto", "detalhe")).trim();
    if (!titulo && !descricao) continue;
    const fala = obj(to.fala);
    topicos.push({
      titulo: titulo || descricao,
      descricao: titulo ? descricao : "",
      instante_ms: num(chave(to, "instante_ms", "instante", "ms", "tempo_ms")),
      fala: fala ? { quem: str(fala.quem), texto: str(fala.texto) } : null,
    });
  }
  return topicos;
}

export function normalizarResumo(conteudo: unknown): Resumo | null {
  if (typeof conteudo === "string" && conteudo.trim()) {
    return { titulo: "", texto: conteudo, capitulo: null };
  }
  const o = obj(conteudo);
  if (!o) return null;
  const texto = str(chave(o, "texto", "resumo", "conteudo", "markdown")).trim();
  if (!texto) return null;
  return {
    titulo: str(chave(o, "titulo", "title")).trim(),
    texto,
    capitulo: str(chave(o, "capitulo", "capitulo_livro")).trim() || null,
  };
}

export function normalizarExercicios(conteudo: unknown): Questao[] {
  const o = obj(conteudo);
  const bruta = Array.isArray(conteudo)
    ? conteudo
    : lista(chave(o ?? {}, "exercicios", "questoes", "items"));
  const questoes: Questao[] = [];
  for (const [i, q] of bruta.entries()) {
    const qo = obj(q);
    if (!qo) continue;
    const enunciado = str(chave(qo, "enunciado", "pergunta", "questao", "texto")).trim();
    if (!enunciado) continue;
    const tipoBruto = str(chave(qo, "tipo", "formato")).toLowerCase();
    const alternativas = lista(chave(qo, "alternativas", "opcoes", "options"))
      .map((a) => str(obj(a)?.texto ?? a).trim())
      .filter(Boolean);
    const tipo: Questao["tipo"] =
      tipoBruto.includes("aberta") || (alternativas.length === 0 && !tipoBruto.includes("multi"))
        ? "aberta"
        : "multipla_escolha";
    questoes.push({
      numero: num(chave(qo, "numero", "n", "id", "indice")) ?? i + 1,
      tipo,
      enunciado,
      alternativas,
      gabarito: str(chave(qo, "gabarito", "resposta", "resposta_correta", "correta")).trim(),
      explicacao: str(chave(qo, "explicacao", "comentario", "feedback")).trim(),
      duvida_relacionada: str(chave(qo, "duvida_relacionada", "duvida")).trim() || null,
    });
  }
  return questoes.sort((a, b) => a.numero - b.numero);
}

export function normalizarSlides(conteudo: unknown): Slides {
  const o = obj(conteudo);
  // Variações: string html única, {html}, {slides:[...]}, array direto.
  if (typeof conteudo === "string" && conteudo.trim()) {
    return { slides: [{ titulo: "", html: conteudo }], elementos: [] };
  }
  const htmlDireto = o ? str(chave(o, "html")) : "";
  if (!Array.isArray(conteudo) && o && htmlDireto.trim() && !o.slides) {
    return { slides: [{ titulo: str(o.titulo), html: htmlDireto }], elementos: [] };
  }
  const bruta = Array.isArray(conteudo) ? conteudo : lista(o?.slides);
  const slides: Slide[] = [];
  for (const s of bruta) {
    const so = obj(s);
    if (!so) continue;
    const html = str(chave(so, "html", "conteudo", "corpo")).trim();
    if (!html) continue;
    slides.push({ titulo: str(chave(so, "titulo", "title")).trim(), html });
  }
  const elementos: ElementoQuadro[] = [];
  for (const e of lista(o?.elementos)) {
    const eo = obj(e);
    if (!eo || !eo.id) continue;
    elementos.push({ id: str(eo.id), tipo: str(eo.tipo), conteudo: str(eo.conteudo) });
  }
  return { slides, elementos };
}

export function normalizarPontos(conteudo: unknown): PontoAtencao[] {
  const o = obj(conteudo);
  const bruta = Array.isArray(conteudo)
    ? conteudo
    : lista(chave(o ?? {}, "pontos", "pontos_de_atencao", "items"));
  const pontos: PontoAtencao[] = [];
  for (const p of bruta) {
    const po = obj(p);
    if (!po) {
      if (typeof p === "string" && p.trim())
        pontos.push({ ponto: p.trim(), motivo: "", sugestao_proxima_aula: "" });
      continue;
    }
    const ponto = str(chave(po, "ponto", "titulo", "topico", "tema")).trim();
    if (!ponto) continue;
    pontos.push({
      ponto,
      motivo: str(chave(po, "motivo", "razao", "porque")).trim(),
      sugestao_proxima_aula: str(
        chave(po, "sugestao_proxima_aula", "sugestao", "proxima_aula"),
      ).trim(),
    });
  }
  return pontos;
}

/** 734_000 → "12:14". Acima de 1 h: "1:02:03". */
export function formatarInstante(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "--:--";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${ss}`
    : `${String(m).padStart(2, "0")}:${ss}`;
}

/** Comparação tolerante para gabarito de múltipla escolha (acentos/caixa/espaços). */
export function normalizarTexto(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A resposta bate com o gabarito? O pós-aula grava o gabarito como o texto da
 * alternativa certa, mas aceita também letra ("a"–"d") ou o próprio texto.
 */
export function gabaritoCorreto(
  resposta: string,
  questao: Questao,
): boolean {
  const r = normalizarTexto(resposta);
  const g = normalizarTexto(questao.gabarito);
  if (!r || !g) return false;
  if (r === g) return true;
  // Gabarito como letra ("a", "b", "c", "d") apontando para a alternativa.
  if (/^[a-e]$/.test(g)) {
    const idx = g.charCodeAt(0) - 97;
    return normalizarTexto(questao.alternativas[idx] ?? "") === r;
  }
  // Gabarito citando o texto da alternativa com prefixo ("b) valor" etc.).
  const gSemLetra = g.replace(/^[a-e]\s*[-–).]\s*/, "");
  if (gSemLetra && r === gSemLetra) return true;
  // Resposta é uma das alternativas e o gabarito contém/contém-se nela.
  const alternativas = questao.alternativas.map(normalizarTexto);
  const idxResp = alternativas.indexOf(r);
  if (idxResp >= 0) {
    const alt = alternativas[idxResp];
    if (g === alt || g.includes(alt) || alt.includes(g)) return true;
    if (gSemLetra && (gSemLetra === alt || gSemLetra.includes(alt))) return true;
  }
  return false;
}

const ROTULO_DESENHO: Record<string, string> = {
  titulo: "Título",
  texto: "Texto",
  formula: "Fórmula",
  grafico_funcao: "Gráfico",
  diagrama: "Diagrama",
  figura: "Figura",
  seta: "Seta",
  destaque: "Destaque",
};

function escaparHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Troca `<div data-desenho="ID"></div>` por uma caixa com o desenho do quadro
 * (renderização real dos tipos é do Marcello; aqui mostramos tipo + conteúdo).
 */
export function htmlSlideComDesenhos(html: string, elementos: ElementoQuadro[]): string {
  const porId = new Map(elementos.map((e) => [e.id, e]));
  return html.replace(
    /<div\s+data-desenho=["']([^"']+)["']\s*>\s*<\/div>/g,
    (_m, id: string) => {
      const e = porId.get(id);
      const rotulo = ROTULO_DESENHO[e?.tipo ?? ""] ?? "Desenho do quadro";
      const conteudo = e?.conteudo ? escaparHtml(e.conteudo) : "(desenho da aula)";
      return `<div class="desenho"><span class="desenho-tipo">${escaparHtml(rotulo)}</span><p>${conteudo}</p></div>`;
    },
  );
}

/** HTML completo e seguro para o srcdoc do iframe do slide. */
export function docSlide(slide: Slide, elementos: ElementoQuadro[]): string {
  const corpo = htmlSlideComDesenhos(slide.html, elementos);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<style>
  body{font-family:ui-sans-serif,system-ui,sans-serif;margin:0;padding:20px;color:#18181b;background:#fff}
  h2{font-size:1.25rem;margin:0 0 .75rem}
  p,li{font-size:.95rem;line-height:1.55}
  ul{padding-left:1.25rem}
  .desenho{border:1.5px dashed #a1a1aa;border-radius:10px;padding:10px 12px;margin:12px 0;background:#fafafa}
  .desenho-tipo{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:#71717a}
  .desenho p{margin:.25rem 0 0;font-family:ui-monospace,monospace;font-size:.85rem}
</style></head><body>${corpo}</body></html>`;
}
