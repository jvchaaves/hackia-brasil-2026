import { validarSvg } from "./svg-seguro";
import type {
  Area,
  ConteudoIlustracao,
  CorIlustracao,
  Elemento,
  ElementoNoQuadro,
  EstadoQuadro,
  EventoQuadro,
  FormaIlustracao,
  TipoElemento,
} from "./tipos";

// ---------- Grade (1280×720) ----------
export const LARGURA = 1280;
export const ALTURA = 720;
const MARGEM = 32;
const ALTURA_TOPO = 110;
const ESPACO = 16;

export interface Retangulo { x: number; y: number; w: number; h: number }

type Celula = "topo" | "sup_esq" | "sup_centro" | "sup_dir" | "inf_esq" | "inf_centro" | "inf_dir";

export const CELULAS_DA_AREA: Record<Area, Celula[]> = {
  topo: ["topo"],
  sup_esq: ["sup_esq"],
  sup_centro: ["sup_centro"],
  sup_dir: ["sup_dir"],
  inf_esq: ["inf_esq"],
  inf_centro: ["inf_centro"],
  inf_dir: ["inf_dir"],
  esquerda: ["sup_esq", "inf_esq"],
  centro: ["sup_centro", "inf_centro"],
  direita: ["sup_dir", "inf_dir"],
  superior: ["sup_esq", "sup_centro", "sup_dir"],
  inferior: ["inf_esq", "inf_centro", "inf_dir"],
};

export const AREAS = Object.keys(CELULAS_DA_AREA) as Area[];

/** Ordem de preenchimento automático quando o agente não escolhe a área. */
export const ORDEM_AUTOMATICA: Celula[] = ["sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir"];

const colunaW = (LARGURA - 2 * MARGEM - 2 * ESPACO) / 3;
const corpoY = MARGEM + ALTURA_TOPO + ESPACO;
const linhaH = (ALTURA - corpoY - MARGEM - ESPACO) / 2;

function retanguloDaCelula(c: Celula): Retangulo {
  if (c === "topo") return { x: MARGEM, y: MARGEM, w: LARGURA - 2 * MARGEM, h: ALTURA_TOPO };
  const [linha, coluna] = c.split("_") as ["sup" | "inf", "esq" | "centro" | "dir"];
  const ci = { esq: 0, centro: 1, dir: 2 }[coluna];
  const li = linha === "sup" ? 0 : 1;
  return { x: MARGEM + ci * (colunaW + ESPACO), y: corpoY + li * (linhaH + ESPACO), w: colunaW, h: linhaH };
}

export function retanguloDaArea(area: Area): Retangulo {
  const rs = CELULAS_DA_AREA[area].map(retanguloDaCelula);
  const x = Math.min(...rs.map((r) => r.x));
  const y = Math.min(...rs.map((r) => r.y));
  const x2 = Math.max(...rs.map((r) => r.x + r.w));
  const y2 = Math.max(...rs.map((r) => r.y + r.h));
  return { x, y, w: x2 - x, h: y2 - y };
}

// ---------- Validação (o que chega do canal é JSON não confiável) ----------
export const MAX_ELEMENTOS = 6;
const TIPOS: TipoElemento[] = ["titulo", "texto", "formula", "grafico_funcao", "diagrama", "figura", "ilustracao", "seta", "destaque"];
export const SOBREPOSTOS: TipoElemento[] = ["seta", "destaque"];

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Ilustração: o modelo só escolhe números, textos curtos e uma cor da paleta. Nada de markup, URL ou estilo.
export const ILUSTRACAO = { maxFormas: 40, maxPontos: 48, maxDescricao: 120, maxTexto: 40, maxCaminho: 2400 } as const;
export const CORES_ILUSTRACAO: CorIlustracao[] = ["tinta", "azul", "verde", "vermelho", "amarelo", "rosa"];

/**
 * Caminho SVG reescrito do zero: só comandos M L H V C S Q T Z (maiúsculos ou minúsculos) e números,
 * cortados em -10..110 com uma casa. Arco (A) e qualquer outro caractere derrubam o caminho. Vazio → null.
 */
export function normalizarCaminho(d: unknown): string | null {
  if (typeof d !== "string" || !d.trim() || d.length > ILUSTRACAO.maxCaminho) return null;
  const tokens = d.match(/[MLHVCSQTZmlhvcsqtz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[\s,]+|./g) ?? [];
  const saida: string[] = [];
  for (const t of tokens) {
    if (/^[\s,]+$/.test(t)) continue;
    if (/^[MLHVCSQTZmlhvcsqtz]$/.test(t)) saida.push(t);
    else if (/^-?(?:\d|\.\d)/.test(t)) {
      const n = Number(t);
      if (!Number.isFinite(n)) return null;
      saida.push(String(Math.round(Math.min(110, Math.max(-10, n)) * 10) / 10));
    } else return null;
  }
  return saida.length >= 3 && /^[Mm]$/.test(saida[0]) ? saida.join(" ") : null;
}
const corDa = (c: unknown): CorIlustracao | undefined => (CORES_ILUSTRACAO.includes(c as CorIlustracao) ? (c as CorIlustracao) : undefined);
function traco(f: Record<string, unknown>) {
  const cor = corDa(f.cor), preenchimento = corDa(f.preenchimento);
  return { ...(cor ? { cor } : {}), ...(preenchimento ? { preenchimento } : {}) };
}

const coordenada = (n: unknown): number | null =>
  typeof n === "number" && Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n)) * 10) / 10 : null;
/** Texto puro numa linha, cortado no limite. Vazio vira null. */
const textoCurto = (t: unknown, max: number): string | null => {
  if (typeof t !== "string") return null;
  const limpo = t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return limpo || null;
};

function validarForma(f: unknown): FormaIlustracao | null {
  if (!ehObjeto(f)) return null;
  if (f.tipo === "linha") {
    if (!Array.isArray(f.pontos)) return null;
    const pontos: [number, number][] = [];
    for (const p of f.pontos.slice(0, ILUSTRACAO.maxPontos)) {
      if (!Array.isArray(p) || p.length !== 2) continue;
      const x = coordenada(p[0]), y = coordenada(p[1]);
      if (x !== null && y !== null) pontos.push([x, y]);
    }
    if (pontos.length < 2) return null;
    return { tipo: "linha", pontos, ...(f.fechada === true ? { fechada: true } : {}), ...traco(f) };
  }
  if (f.tipo === "caminho") {
    const d = normalizarCaminho(f.d);
    return d ? { tipo: "caminho", d, ...traco(f) } : null;
  }
  if (f.tipo === "circulo") {
    const x = coordenada(f.x), y = coordenada(f.y), r = coordenada(f.r);
    return x !== null && y !== null && r !== null && r >= 0.5 && r <= 50 ? { tipo: "circulo", x, y, r, ...traco(f) } : null;
  }
  if (f.tipo === "rotulo") {
    const x = coordenada(f.x), y = coordenada(f.y), texto = textoCurto(f.texto, ILUSTRACAO.maxTexto);
    return x !== null && y !== null && texto ? { tipo: "rotulo", x, y, texto } : null;
  }
  return null;
}

/** Reconstrói a ilustração só com campos conhecidos; sem nenhuma forma válida, o desenho é descartado. */
export function validarIlustracao(c: Record<string, unknown>): ConteudoIlustracao | null {
  if (c.svg !== undefined) {
    const svg = validarSvg(c.svg);
    return svg ? { descricao: textoCurto(c.descricao, ILUSTRACAO.maxDescricao) ?? "", svg } : null;
  }
  if (!Array.isArray(c.formas)) return null;
  const formas = c.formas.slice(0, ILUSTRACAO.maxFormas).map(validarForma).filter((f): f is FormaIlustracao => f !== null);
  if (!formas.length) return null;
  return { descricao: textoCurto(c.descricao, ILUSTRACAO.maxDescricao) ?? "", formas };
}

/** Teto de folhas por aula: uma aula de 1 h não chega perto; protege de `pagina: 1e9` (alocação sem limite). */
export const MAX_PAGINAS = 100;
/** Número de folha 1-based dentro do teto, ou null. */
const numeroPagina = (n: unknown): number | null =>
  typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAX_PAGINAS ? n : null;
/**
 * `pagina` opcional (desenhar, estado_completo): ausente (ou null) fica ausente; presente e inválida derruba o evento,
 * para a foto ou o pacote de uma folha nunca cair na folha errada.
 */
function comPagina(ev: Record<string, unknown>, bruto: unknown): EventoQuadro | null {
  delete ev.pagina;
  if (bruto === undefined || bruto === null) return ev as unknown as EventoQuadro;
  const pagina = numeroPagina(bruto);
  return pagina === null ? null : ({ ...ev, pagina } as unknown as EventoQuadro);
}

const ausente = (v: unknown) => v === undefined || v === null;
const soTexto = (v: unknown) => ausente(v) || typeof v === "string";
const finito = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const faixa = (v: unknown) => ausente(v) || (Array.isArray(v) && v.length === 2 && v.every(finito));
const listaDe = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.every(ok);

/**
 * Tipos que o Quadro.tsx assume sem checar. Um objeto, número ou lista no lugar de texto (ou `ligacoes` que não
 * é lista) derruba a renderização da página inteira, e a página é o que o Meet transmite: o elemento é descartado
 * e o resto do quadro segue. Espelha agente/ferramentas.py::_validar_tipos_do_conteudo.
 */
function conteudoValido(tipo: TipoElemento, c: Record<string, unknown>): boolean {
  switch (tipo) {
    case "titulo": return typeof c.texto === "string";
    case "texto": return soTexto(c.texto) && (ausente(c.itens) || listaDe(c.itens, (i) => typeof i === "string"));
    case "formula": return typeof c.tex === "string" && soTexto(c.legenda);
    case "grafico_funcao":
      return typeof c.expressao === "string" && soTexto(c.rotulo) && faixa(c.x) && faixa(c.y)
        && (ausente(c.pontos) || listaDe(c.pontos, (p) => ehObjeto(p) && finito(p.x) && finito(p.y) && soTexto(p.rotulo)));
    case "diagrama":
      return listaDe(c.nos, (n) => ehObjeto(n) && typeof n.id === "string" && typeof n.texto === "string")
        && (ausente(c.ligacoes) || listaDe(c.ligacoes, (l) => ehObjeto(l) && typeof l.de === "string" && typeof l.para === "string" && soTexto(l.rotulo)));
    case "figura":
      return soTexto(c.legenda)
        && (ausente(c.rotulos) || (ehObjeto(c.rotulos) && Object.values(c.rotulos).every((v) => typeof v === "string")))
        && (ausente(c.partes) || finito(c.partes)) && (ausente(c.pintadas) || finito(c.pintadas));
    case "seta": return typeof c.de === "string" && typeof c.para === "string" && soTexto(c.rotulo);
    case "destaque": return typeof c.alvo === "string";
    default: return true; // ilustracao é remontada do zero em validarIlustracao
  }
}

function validarElemento(bruto: unknown): Elemento | null {
  if (!ehObjeto(bruto)) return null;
  if (typeof bruto.id !== "string" || !bruto.id) return null;
  if (!TIPOS.includes(bruto.tipo as TipoElemento)) return null;
  if (!ehObjeto(bruto.conteudo)) return null;
  if (!conteudoValido(bruto.tipo as TipoElemento, bruto.conteudo)) return null;
  let v = bruto;
  if (v.tipo === "ilustracao") {
    // campos fora do catálogo não passam: o elemento é remontado do zero
    const conteudo = validarIlustracao(v.conteudo as Record<string, unknown>);
    if (!conteudo) return null;
    v = { id: v.id, tipo: "ilustracao", conteudo, ...(v.area !== undefined ? { area: v.area } : {}) };
  }
  if (v.area !== undefined && !AREAS.includes(v.area as Area)) {
    // área desconhecida vira posicionamento automático, em vez de perder o desenho
    const copia = { ...v };
    delete copia.area;
    return copia as unknown as Elemento;
  }
  return v as unknown as Elemento;
}

/** Converte JSON bruto num evento válido, ou null. Elementos inválidos são descartados um a um. */
export function validarEvento(bruto: unknown): EventoQuadro | null {
  let v = bruto;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (!ehObjeto(v) || typeof v.tipo !== "string") return null;
  const elementos = (lista: unknown) =>
    Array.isArray(lista) ? lista.map(validarElemento).filter((e): e is Elemento => e !== null) : [];
  switch (v.tipo) {
    case "desenhar":
    case "estado_completo":
      return comPagina({ ...v, v: 1, tipo: v.tipo, elementos: elementos(v.elementos) }, v.pagina);
    case "focar_pagina": {
      const pagina = numeroPagina(v.pagina);
      return pagina === null ? null : ({ ...(v as object), v: 1, tipo: "focar_pagina", pagina } as EventoQuadro);
    }
    case "visao_geral": {
      const de = numeroPagina(v.de), ate = numeroPagina(v.ate);
      return de === null || ate === null || ate < de ? null : ({ v: 1, tipo: "visao_geral", de, ate, ...(typeof v.seq === "number" ? { seq: v.seq } : {}) } as EventoQuadro);
    }
    case "limpar_quadro":
    case "preferencias":
      return { ...(v as object), v: 1 } as EventoQuadro;
    case "destacar":
      return typeof v.id === "string" ? ({ ...(v as object), v: 1 } as EventoQuadro) : null;
    case "remover":
      return Array.isArray(v.ids) ? ({ ...(v as object), v: 1 } as EventoQuadro) : null;
    case "roteiro":
      return Array.isArray(v.passos) && typeof v.atual === "number" ? ({ ...(v as object), v: 1 } as EventoQuadro) : null;
    default:
      return null;
  }
}

// ---------- Redutor ----------
export const estadoInicial = (): EstadoQuadro => ({
  elementos: [],
  roteiro: null,
  preferencias: {},
  ultimoSeq: -1,
  contador: 0,
});

export function celulasOcupadas(lista: ElementoNoQuadro[]): Map<Celula, string> {
  const m = new Map<Celula, string>();
  for (const e of lista) if (e.area) for (const c of CELULAS_DA_AREA[e.area]) m.set(c, e.elemento.id);
  return m;
}

/** Remove elementos e tudo o que aponta para eles (setas e destaques órfãos). */
export function removerIds(lista: ElementoNoQuadro[], ids: Set<string>): ElementoNoQuadro[] {
  const restantes = lista.filter((e) => !ids.has(e.elemento.id));
  const vivos = new Set(restantes.map((e) => e.elemento.id));
  return restantes.filter((e) => {
    const el = e.elemento;
    if (el.tipo === "seta") return vivos.has(el.conteudo.de) && vivos.has(el.conteudo.para);
    if (el.tipo === "destaque") return vivos.has(el.conteudo.alvo);
    return true;
  });
}

function escolherArea(el: Elemento, lista: ElementoNoQuadro[]): Area {
  if (el.area) return el.area;
  if (el.tipo === "titulo") return "topo";
  const ocupadas = celulasOcupadas(lista);
  const livre = ORDEM_AUTOMATICA.find((c) => !ocupadas.has(c));
  if (livre) return livre;
  // quadro cheio: reaproveita a célula do elemento mais antigo
  const maisAntigo = lista.filter((e) => e.area && e.area !== "topo").sort((a, b) => a.ordem - b.ordem)[0];
  return maisAntigo ? CELULAS_DA_AREA[maisAntigo.area as Area][0] : "sup_esq";
}

function adicionar(estado: EstadoQuadro, el: Elemento): EstadoQuadro {
  let lista = removerIds(estado.elementos, new Set([el.id])); // mesmo id = substituir
  let contador = estado.contador;

  if (SOBREPOSTOS.includes(el.tipo)) {
    lista = [...lista, { elemento: el, area: null, ordem: contador++ }];
    return { ...estado, elementos: removerIds(lista, new Set()), contador };
  }

  const area = escolherArea(el, lista);
  const ocupadas = celulasOcupadas(lista);
  const conflitos = new Set(CELULAS_DA_AREA[area].map((c) => ocupadas.get(c)).filter((id): id is string => !!id));
  lista = removerIds(lista, conflitos);
  lista = [...lista, { elemento: el, area, ordem: contador++ }];

  // Teto de elementos visíveis (anti-objetivo: quadro poluído). O título fica.
  const principais = () => lista.filter((e) => e.area !== null);
  while (principais().length > MAX_ELEMENTOS) {
    const antigo = principais().filter((e) => e.area !== "topo").sort((a, b) => a.ordem - b.ordem)[0];
    lista = removerIds(lista, new Set([antigo.elemento.id]));
  }
  return { ...estado, elementos: lista, contador };
}

export function aplicarEvento(estado: EstadoQuadro, ev: EventoQuadro): EstadoQuadro {
  if (typeof ev.seq === "number") {
    if (ev.seq <= estado.ultimoSeq && ev.tipo !== "estado_completo") return estado;
    estado = { ...estado, ultimoSeq: Math.max(estado.ultimoSeq, ev.seq) };
  }
  switch (ev.tipo) {
    case "desenhar":
      return ev.elementos.reduce(adicionar, estado);
    case "limpar_quadro":
      return { ...estado, elementos: [] };
    case "destacar":
      return adicionar(estado, {
        id: `destaque-${ev.id}`,
        tipo: "destaque",
        conteudo: { alvo: ev.id, estilo: ev.estilo },
      });
    case "remover":
      return { ...estado, elementos: removerIds(estado.elementos, new Set(ev.ids)) };
    case "roteiro":
      return { ...estado, roteiro: { passos: ev.passos, atual: ev.atual } };
    case "preferencias":
      return { ...estado, preferencias: { ...estado.preferencias, ...ev.preferencias } };
    case "focar_pagina":
    case "visao_geral":
      return estado; // uma folha só: quem pagina e afasta é o caderno (caderno.ts)
    case "estado_completo": {
      const base: EstadoQuadro = {
        ...estadoInicial(),
        // a foto completa reinicia a contagem (o agente pode ter reiniciado e recomeçado do 0)
        ultimoSeq: typeof ev.seq === "number" ? ev.seq : -1,
        roteiro: ev.roteiro ?? null,
        preferencias: ev.preferencias ?? estado.preferencias,
      };
      return ev.elementos.reduce(adicionar, base);
    }
  }
}
