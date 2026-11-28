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

import type { Elemento, PecaFigura } from "@/src/quadro/tipos";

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
  desenhos: string[]; // ids dos elementos usados no slide
}

/** Elemento do quadro guardado no artefato. `conteudo` é o objeto por tipo da D15
 *  (src/quadro/tipos.ts); artefatos antigos trazem texto livre. */
export interface ElementoQuadro {
  id: string;
  tipo: string;
  conteudo: unknown;
  area?: string;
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
    return { slides: [{ titulo: "", html: conteudo, desenhos: [] }], elementos: [] };
  }
  const htmlDireto = o ? str(chave(o, "html")) : "";
  if (!Array.isArray(conteudo) && o && htmlDireto.trim() && !o.slides) {
    return { slides: [{ titulo: str(o.titulo), html: htmlDireto, desenhos: [] }], elementos: [] };
  }
  const bruta = Array.isArray(conteudo) ? conteudo : lista(o?.slides);
  const slides: Slide[] = [];
  for (const s of bruta) {
    const so = obj(s);
    if (!so) continue;
    const html = str(chave(so, "html", "conteudo", "corpo")).trim();
    if (!html) continue;
    const desenhos = lista(so.desenhos).map((d) => str(d).trim()).filter(Boolean);
    slides.push({ titulo: str(chave(so, "titulo", "title")).trim(), html, desenhos });
  }
  const elementos: ElementoQuadro[] = [];
  for (const e of lista(o?.elementos)) {
    const eo = obj(e);
    if (!eo || !eo.id) continue;
    const conteudo = obj(eo.conteudo) ?? str(eo.conteudo);
    elementos.push({ id: str(eo.id), tipo: str(eo.tipo), conteudo, ...(eo.area ? { area: str(eo.area) } : {}) });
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

/** `parte` aparece em `todo` como palavras inteiras ("meiose i" não está em "meiose ii"). */
function contemInteiro(todo: string, parte: string): boolean {
  let i = todo.indexOf(parte);
  while (i >= 0) {
    const antes = todo[i - 1];
    const depois = todo[i + parte.length];
    if (!(antes && /[a-z0-9]/.test(antes)) && !(depois && /[a-z0-9]/.test(depois))) return true;
    i = todo.indexOf(parte, i + 1);
  }
  return false;
}

/**
 * Índice da única alternativa certa, ou -1 se o gabarito não aponta para uma só.
 * Ordem: texto idêntico, letra ("b", "b) texto"), e por fim texto com sobra
 * (a alternativa inteira dentro do gabarito, ou o contrário), sem ambiguidade.
 */
function indiceDoGabarito(g: string, alternativas: string[]): number {
  const igual = alternativas.indexOf(g);
  if (igual >= 0) return igual;
  const letra = /^([a-e])(?:\s*[-–).:]\s*(.*))?$/.exec(g);
  if (letra) {
    const resto = letra[2] ?? "";
    const idx = letra[1].charCodeAt(0) - 97;
    const porTexto = resto ? alternativas.indexOf(resto) : -1;
    if (porTexto >= 0) return porTexto;
    const daLetra = alternativas[idx];
    if (daLetra && (!resto || contemInteiro(resto, daLetra) || contemInteiro(daLetra, resto))) return idx;
  }
  // Mais de uma alternativa dentro do gabarito: vale a mais longa, se ela contém as outras ("prófase" × "prófase I").
  const dentro = alternativas
    .map((alt, i) => ({ alt, i }))
    .filter(({ alt }) => alt && contemInteiro(g, alt))
    .sort((a, b) => b.alt.length - a.alt.length);
  if (dentro.length) return dentro.slice(1).every(({ alt }) => alt !== dentro[0].alt && dentro[0].alt.includes(alt)) ? dentro[0].i : -1;
  const fora = alternativas.flatMap((alt, i) => (contemInteiro(alt, g) ? [i] : []));
  return fora.length === 1 ? fora[0] : -1;
}

/**
 * A resposta bate com o gabarito? O pós-aula grava o gabarito como o texto da
 * alternativa certa, mas aceita também letra ("a"–"d") ou o próprio texto.
 * Com alternativas, só uma é a certa: "Meiose II" não vale por conter "Meiose I".
 */
export function gabaritoCorreto(
  resposta: string,
  questao: Questao,
): boolean {
  const r = normalizarTexto(resposta);
  const g = normalizarTexto(questao.gabarito);
  if (!r || !g) return false;
  if (r === g) return true;
  const alternativas = questao.alternativas.map(normalizarTexto);
  if (alternativas.length) {
    const certa = indiceDoGabarito(g, alternativas);
    if (certa >= 0) return alternativas[certa] === r;
  }
  // Sem alternativa identificável: gabarito com prefixo de letra ("b) valor").
  const gSemLetra = g.replace(/^[a-e]\s*[-–).]\s*/, "");
  return !!gSemLetra && r === gSemLetra;
}


// ---------- Slides com os desenhos do quadro (T31) ----------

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

const PECAS: PecaFigura[] = ["celula", "cromossomo", "triangulo", "atomo", "fracao"];
const FORMAS = ["fluxo", "ciclo", "mapa"] as const;

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const par = (v: unknown): [number, number] | undefined =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) && v[0] !== v[1]
    ? [v[0], v[1]]
    : undefined;
const semIndefinidos = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/**
 * Elemento do artefato → elemento desenhável pelo quadro (D15), ou null se o conteúdo
 * não for o objeto por tipo (formato antigo em texto livre, campo faltando, seta/destaque
 * soltos). Copia só os campos conhecidos, para o renderer nunca receber lixo da IA.
 */
export function elementoDoQuadro(e: ElementoQuadro): Elemento | null {
  const c = obj(e.conteudo);
  if (!c) return null;
  const id = e.id;
  switch (e.tipo) {
    case "titulo": {
      const t = texto(c.texto);
      return t ? { id, tipo: "titulo", conteudo: { texto: t } } : null;
    }
    case "texto": {
      const itens = lista(c.itens).map(texto).filter((x): x is string => !!x);
      const t = texto(c.texto);
      if (!itens.length && !t) return null;
      return { id, tipo: "texto", conteudo: itens.length ? { itens } : { texto: t! } };
    }
    case "formula": {
      const tex = texto(c.tex);
      return tex ? { id, tipo: "formula", conteudo: semIndefinidos({ tex, legenda: texto(c.legenda) ?? undefined }) } : null;
    }
    case "grafico_funcao": {
      const expressao = texto(c.expressao);
      if (!expressao) return null;
      const pontos = lista(c.pontos)
        .map(obj)
        .filter((p): p is Record<string, unknown> => !!p && num(p.x) !== null && num(p.y) !== null)
        .map((p) => semIndefinidos({ x: num(p.x)!, y: num(p.y)!, rotulo: texto(p.rotulo) ?? undefined }));
      return {
        id,
        tipo: "grafico_funcao",
        conteudo: semIndefinidos({
          expressao,
          x: par(c.x),
          y: par(c.y),
          pontos: pontos.length ? pontos : undefined,
          rotulo: texto(c.rotulo) ?? undefined,
        }),
      };
    }
    case "diagrama": {
      const forma = FORMAS.find((f) => f === c.forma);
      const nos = lista(c.nos)
        .map(obj)
        .filter((n): n is Record<string, unknown> => !!n && !!texto(n.id) && !!texto(n.texto))
        .map((n) => ({ id: texto(n.id)!, texto: texto(n.texto)! }));
      if (!forma || !nos.length) return null;
      const ids = new Set(nos.map((n) => n.id));
      const ligacoes = Array.isArray(c.ligacoes)
        ? c.ligacoes
            .map(obj)
            .filter((l): l is Record<string, unknown> => !!l && ids.has(str(l.de)) && ids.has(str(l.para)))
            .map((l) => semIndefinidos({ de: str(l.de), para: str(l.para), rotulo: texto(l.rotulo) ?? undefined }))
        : undefined;
      return { id, tipo: "diagrama", conteudo: semIndefinidos({ forma, nos, ligacoes: ligacoes?.length ? ligacoes : undefined }) };
    }
    case "figura": {
      const peca = PECAS.find((p) => p === c.peca);
      if (!peca) return null;
      const ro = obj(c.rotulos);
      const rotulos = ro
        ? Object.fromEntries(Object.entries(ro).map(([k, v]) => [k, texto(v)]).filter((kv): kv is [string, string] => !!kv[1]))
        : {};
      return {
        id,
        tipo: "figura",
        conteudo: semIndefinidos({
          peca,
          rotulos: Object.keys(rotulos).length ? rotulos : undefined,
          legenda: texto(c.legenda) ?? undefined,
          partes: num(c.partes) ?? undefined,
          pintadas: num(c.pintadas) ?? undefined,
        }),
      };
    }
    default:
      return null; // seta/destaque dependem de outros elementos no quadro
  }
}

/** Texto do cartão de fallback (formato antigo ou conteúdo que o quadro não desenha). */
function textoDoDesenho(e: ElementoQuadro | undefined): string {
  if (!e) return "(desenho da aula)";
  if (typeof e.conteudo === "string" && e.conteudo.trim()) return e.conteudo.trim();
  const c = obj(e.conteudo);
  const achado = c && [c.texto, c.tex, c.expressao, c.legenda, c.rotulo].map(texto).find(Boolean);
  return achado ?? "(desenho da aula)";
}

const TAGS_PERMITIDAS = new Set([
  "h1", "h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "em", "b", "i", "u",
  "br", "small", "sub", "sup", "code", "span", "blockquote",
]);

/**
 * HTML da IA → HTML seguro para innerHTML: escapa tudo e devolve só as tags da lista,
 * sem nenhum atributo (nada de on*, style, href, src). <script>/<style> somem com o conteúdo.
 */
export function sanitizarHtml(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|template)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/&lt;(\/?)([a-zA-Z][a-zA-Z0-9]*)\b(?:(?!&gt;)[\s\S])*?&gt;/g, (_m, barra: string, tag: string) => {
      const t = tag.toLowerCase();
      return TAGS_PERMITIDAS.has(t) ? `<${barra}${t}>` : "";
    });
}

export type ParteSlide =
  | { tipo: "html"; html: string }
  | { tipo: "desenho"; id: string; elemento: Elemento }
  | { tipo: "cartao"; id: string; rotulo: string; texto: string };

const MARCADOR_DESENHO = /<div\b[^>]*?\bdata-desenho\s*=\s*["']([^"']+)["'][^>]*?(?:\/>|>\s*<\/div\s*>)/gi;

/**
 * Quebra o HTML do slide nos `<div data-desenho="ID">`: trechos de HTML sanitizado
 * intercalados com desenhos do quadro (conteúdo D15) ou, no formato antigo, o cartão
 * de texto. Ids listados em `desenhos` sem marcador no HTML entram no fim.
 */
export function partesDoSlide(slide: Slide, elementos: ElementoQuadro[]): ParteSlide[] {
  const porId = new Map(elementos.map((e) => [e.id, e]));
  const partes: ParteSlide[] = [];
  const usados = new Set<string>();
  const html = (trecho: string) => {
    const limpo = sanitizarHtml(trecho);
    if (limpo.trim()) partes.push({ tipo: "html", html: limpo });
  };
  const desenho = (id: string) => {
    usados.add(id);
    const e = porId.get(id);
    const el = e ? elementoDoQuadro(e) : null;
    if (el) partes.push({ tipo: "desenho", id, elemento: el });
    else partes.push({ tipo: "cartao", id, rotulo: ROTULO_DESENHO[e?.tipo ?? ""] ?? "Desenho do quadro", texto: textoDoDesenho(e) });
  };
  let resto = 0;
  for (const m of slide.html.matchAll(MARCADOR_DESENHO)) {
    html(slide.html.slice(resto, m.index));
    desenho(m[1]);
    resto = m.index! + m[0].length;
  }
  html(slide.html.slice(resto));
  for (const id of slide.desenhos) if (!usados.has(id) && porId.has(id)) desenho(id);
  return partes;
}
