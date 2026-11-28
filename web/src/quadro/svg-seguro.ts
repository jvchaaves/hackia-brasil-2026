// Ilustração do desenhista em SVG rico (V20): o agente manda uma árvore JSON
// `["tag", {atributos}, ...filhos]` já limpa por agente/svg_seguro.py. Aqui a mesma lista é conferida
// de novo (o canal é não confiável) e a árvore vira elementos React: nada de HTML cru, script, estilo,
// link ou imagem externa. Sem imports: os testes rodam direto no `node --test`.

export type NoSvg = [string, Record<string, string>, ...(NoSvg | string)[]];

const ELEMENTOS = new Set([
  "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text", "tspan",
  "defs", "linearGradient", "radialGradient", "stop",
]);
const ATRIBUTOS = new Set([
  "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "dx", "dy", "width", "height", "points",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity",
  "fill-opacity", "stroke-opacity", "fill-rule", "transform", "font-size", "font-weight", "text-anchor",
  "dominant-baseline", "id", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform",
  "fx", "fy", "viewBox",
]);
const MAX_NOS = 600;
const MAX_PROFUNDIDADE = 12;
const MAX_TEXTO = 60;
const MAX_VALOR = 4000;
const PROIBIDO = /[<>"'`\\]|javascript|expression|@import|data:|https?:|\/\//i;
const URL_LOCAL = /^url\(#[A-Za-z][\w-]{0,40}\)$/;
const ID = /^[A-Za-z][\w-]{0,40}$/;

function valorOk(nome: string, valor: string): boolean {
  if (valor.length > MAX_VALOR) return false;
  if (nome === "id") return ID.test(valor);
  if (valor.includes("url(")) return URL_LOCAL.test(valor.trim());
  return !PROIBIDO.test(valor);
}

/** Árvore limpa, ou null se o formato ou algum elemento estiver fora da lista. */
export function validarSvg(bruto: unknown): NoSvg | null {
  let nos = 0;
  const visitar = (no: unknown, fundo: number): NoSvg | null => {
    if (!Array.isArray(no) || no.length < 2 || typeof no[0] !== "string") return null;
    const [tag, atrs, ...filhos] = no as [string, unknown, ...unknown[]];
    if (!ELEMENTOS.has(tag) || fundo > MAX_PROFUNDIDADE || ++nos > MAX_NOS) return null;
    if (typeof atrs !== "object" || atrs === null || Array.isArray(atrs)) return null;
    const limpos: Record<string, string> = {};
    for (const [k, v] of Object.entries(atrs as Record<string, unknown>)) {
      if (!ATRIBUTOS.has(k) || (typeof v !== "string" && typeof v !== "number")) continue;
      const s = String(v);
      if (valorOk(k, s)) limpos[k] = s;
    }
    const saida: (NoSvg | string)[] = [];
    for (const f of filhos) {
      if (typeof f === "string") {
        const t = f.replace(/\s+/g, " ").trim();
        if (t && (tag === "text" || tag === "tspan") && t.length <= MAX_TEXTO && !/[<>]/.test(t)) saida.push(t);
      } else {
        const filho = visitar(f, fundo + 1);
        if (!filho) return null;
        saida.push(filho);
      }
    }
    return [tag, limpos, ...saida];
  };
  const raiz = visitar(bruto, 0);
  return raiz && raiz[0] === "svg" ? raiz : null;
}

/** Atributo SVG em kebab-case → prop do React (stroke-width → strokeWidth). */
export const propReact = (nome: string) => (nome.includes("-") ? nome.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()) : nome);

/**
 * Ids de gradiente únicos por desenho: dois desenhos na mesma página com `id="g1"` pegariam as cores um do
 * outro. Prefixa ids e as referências `url(#...)`.
 */
export function prefixarIds(no: NoSvg, prefixo: string): NoSvg {
  const [tag, atrs, ...filhos] = no;
  const novos: Record<string, string> = {};
  for (const [k, v] of Object.entries(atrs)) {
    novos[k] = k === "id" ? `${prefixo}-${v}` : v.replace(/url\(#([\w-]+)\)/g, (_, id: string) => `url(#${prefixo}-${id})`);
  }
  return [tag, novos, ...filhos.map((f) => (typeof f === "string" ? f : prefixarIds(f, prefixo)))];
}
