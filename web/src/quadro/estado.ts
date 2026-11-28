import type {
  Area,
  Elemento,
  ElementoNoQuadro,
  EstadoQuadro,
  EventoQuadro,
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
const ORDEM_AUTOMATICA: Celula[] = ["sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir"];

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
const TIPOS: TipoElemento[] = ["titulo", "texto", "formula", "grafico_funcao", "diagrama", "figura", "seta", "destaque"];
const SOBREPOSTOS: TipoElemento[] = ["seta", "destaque"];

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function validarElemento(v: unknown): Elemento | null {
  if (!ehObjeto(v)) return null;
  if (typeof v.id !== "string" || !v.id) return null;
  if (!TIPOS.includes(v.tipo as TipoElemento)) return null;
  if (!ehObjeto(v.conteudo)) return null;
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
      return { ...(v as object), v: 1, tipo: "desenhar", elementos: elementos(v.elementos) } as EventoQuadro;
    case "estado_completo":
      return { ...(v as object), v: 1, tipo: "estado_completo", elementos: elementos(v.elementos) } as EventoQuadro;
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

function celulasOcupadas(lista: ElementoNoQuadro[]): Map<Celula, string> {
  const m = new Map<Celula, string>();
  for (const e of lista) if (e.area) for (const c of CELULAS_DA_AREA[e.area]) m.set(c, e.elemento.id);
  return m;
}

/** Remove elementos e tudo o que aponta para eles (setas e destaques órfãos). */
function removerIds(lista: ElementoNoQuadro[], ids: Set<string>): ElementoNoQuadro[] {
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
