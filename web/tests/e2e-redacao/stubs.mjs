// Ensaio e2e da redação (V19) · serviços falsos locais. Nada de rede externa, nada de chave real.
//
//  - Banco: imita o PostgREST do Supabase (o suficiente para o supabase-js do servidor Next):
//      GET/POST/PATCH/DELETE /rest/v1/<tabela>, filtros eq/neq/in/is/gt/gte/lt/lte, select, order, limit, offset,
//      Accept `application/vnd.pgrst.object+json` (single/maybeSingle) e `Prefer: return=representation`.
//      Coluna `id`/`*_id` com valor que não é UUID responde 400 `22P02`, como o Postgres.
//  - TutorIA: POST /redacao/correcao, com modo "ok" | "erro" | "lento".
//  - LiveKit: Twirp JSON em /twirp/livekit.RoomService/*; só guarda o que chegou (SendData etc.).
//
// Cada stub guarda as requisições que recebeu (`.chamadas`) para o ensaio conferir o que o servidor Next enviou.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ouvir(servidor) {
  return new Promise((resolver, rejeitar) => {
    servidor.once("error", rejeitar);
    servidor.listen(0, "127.0.0.1", () => resolver(servidor.address().port));
  });
}

async function corpoDe(req) {
  const partes = [];
  for await (const p of req) partes.push(p);
  return Buffer.concat(partes).toString("utf8");
}

function responder(res, status, corpo, cabecalhos = {}) {
  const texto = corpo === undefined ? "" : typeof corpo === "string" ? corpo : JSON.stringify(corpo);
  res.writeHead(status, { "content-type": "application/json", ...cabecalhos });
  res.end(texto);
}

// ---------------------------------------------------------------- banco (PostgREST)

const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function comoNumero(v) {
  return v !== "" && Number.isFinite(Number(v)) ? Number(v) : v;
}

/** Compara o valor da coluna com o literal do filtro (sempre texto na URL). */
function igual(valor, literal) {
  if (valor === null || valor === undefined) return false;
  return String(valor) === literal;
}

function comparar(a, b) {
  const x = comoNumero(String(a));
  const y = comoNumero(String(b));
  return typeof x === "number" && typeof y === "number" ? x - y : String(a).localeCompare(String(b));
}

/** Valor da coluna; `dados->>id` lê a chave de um jsonb como texto, como o PostgREST. */
function valorDe(linha, coluna) {
  const [base, chave] = coluna.split("->>");
  if (chave === undefined) return linha[base];
  const v = linha[base]?.[chave];
  return v === undefined || v === null ? null : typeof v === "object" ? JSON.stringify(v) : String(v);
}

function filtro(coluna, expressao) {
  const ponto = expressao.indexOf(".");
  const op = expressao.slice(0, ponto);
  const arg = expressao.slice(ponto + 1);
  switch (op) {
    case "eq": return (l) => igual(valorDe(l, coluna), arg);
    case "neq": return (l) => !igual(valorDe(l, coluna), arg);
    case "in": {
      const lista = arg.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      return (l) => lista.some((v) => igual(valorDe(l, coluna), v));
    }
    case "is": return (l) => (arg === "null" ? valorDe(l, coluna) == null : String(valorDe(l, coluna)) === arg);
    case "gt": return (l) => valorDe(l, coluna) != null && comparar(valorDe(l, coluna), arg) > 0;
    case "gte": return (l) => valorDe(l, coluna) != null && comparar(valorDe(l, coluna), arg) >= 0;
    case "lt": return (l) => valorDe(l, coluna) != null && comparar(valorDe(l, coluna), arg) < 0;
    case "lte": return (l) => valorDe(l, coluna) != null && comparar(valorDe(l, coluna), arg) <= 0;
    default: return () => true;
  }
}

function colunaDeUuid(coluna) {
  return coluna === "id" || coluna.endsWith("_id");
}

function projetar(linha, select) {
  if (!select || select === "*" || select.includes("(")) return linha;
  const saida = {};
  for (const c of select.split(",").map((s) => s.trim())) if (c in linha) saida[c] = linha[c];
  return saida;
}

/**
 * Banco em memória. `semente` = { tabela: [linhas] }. Devolve { url, porta, tabelas, chamadas, fechar }.
 * `tabelas` é o estado vivo: o ensaio lê dele o que o servidor persistiu.
 */
export async function iniciarBanco(semente = {}) {
  const tabelas = JSON.parse(JSON.stringify(semente));
  const chamadas = [];

  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url, "http://stub");
    const bruto = await corpoDe(req);
    chamadas.push({ metodo: req.method, caminho: url.pathname, consulta: url.search, corpo: bruto });

    const m = url.pathname.match(/^\/rest\/v1\/([A-Za-z0-9_]+)$/);
    if (!m) return responder(res, 404, { message: "rota desconhecida do stub" });
    const tabela = m[1];
    tabelas[tabela] ??= [];
    const linhas = tabelas[tabela];

    const filtros = [];
    for (const [chave, valor] of url.searchParams) {
      if (RESERVADOS.has(chave)) continue;
      if (colunaDeUuid(chave)) {
        const literais = valor.replace(/^(eq|neq)\./, "").replace(/^in\.\(|\)$/g, "").split(",");
        const ruim = literais.find((v) => v && v !== "null" && !UUID.test(v.replace(/"/g, "")));
        if (!/^(is)\./.test(valor) && ruim !== undefined) {
          return responder(res, 400, { code: "22P02", message: `invalid input syntax for type uuid: "${ruim}"`, details: null, hint: null });
        }
      }
      filtros.push(filtro(chave, valor));
    }
    const casa = (l) => filtros.every((f) => f(l));

    const select = url.searchParams.get("select");
    const quer = req.headers["accept"] ?? "";
    const objeto = quer.includes("application/vnd.pgrst.object+json");
    const devolver = (lista, status = 200) => {
      const saida = lista.map((l) => projetar(l, select));
      if (!objeto) return responder(res, status, saida);
      if (saida.length !== 1) {
        return responder(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${saida.length} rows`, hint: null });
      }
      return responder(res, status, saida[0]);
    };

    if (req.method === "GET" || req.method === "HEAD") {
      let r = linhas.filter(casa);
      const ordem = url.searchParams.get("order");
      if (ordem) {
        const chaves = ordem.split(",").map((o) => {
          const [col, dir] = o.split(".");
          return { col, desc: dir === "desc" };
        });
        r = [...r].sort((a, b) => {
          for (const { col, desc } of chaves) {
            const c = comparar(a[col] ?? "", b[col] ?? "");
            if (c !== 0) return desc ? -c : c;
          }
          return 0;
        });
      }
      const total = r.length;
      const de = Number(url.searchParams.get("offset") ?? 0);
      const limite = url.searchParams.get("limit");
      r = r.slice(de, limite ? de + Number(limite) : undefined);
      // Prefer: count=exact → Content-Range "de-ate/total" (ou "*/total" quando vazio), como o PostgREST.
      if ((req.headers["prefer"] ?? "").includes("count=exact")) {
        res.setHeader("content-range", r.length ? `${de}-${de + r.length - 1}/${total}` : `*/${total}`);
      }
      if (req.method === "HEAD") {
        res.writeHead(200);
        return res.end();
      }
      return devolver(r);
    }

    if (req.method === "POST") {
      let corpo;
      try {
        corpo = JSON.parse(bruto);
      } catch {
        return responder(res, 400, { code: "22P02", message: "json inválido" });
      }
      const novas = (Array.isArray(corpo) ? corpo : [corpo]).map((l) => ({
        id: randomUUID(),
        criado_em: new Date().toISOString(),
        ...l,
      }));
      linhas.push(...novas);
      const quer201 = (req.headers["prefer"] ?? "").includes("return=representation");
      return quer201 ? devolver(novas, 201) : responder(res, 201, undefined);
    }

    if (req.method === "PATCH") {
      const alvo = linhas.filter(casa);
      const mudanca = JSON.parse(bruto || "{}");
      for (const l of alvo) Object.assign(l, mudanca);
      const quer = (req.headers["prefer"] ?? "").includes("return=representation");
      return quer ? devolver(alvo) : responder(res, 204);
    }

    if (req.method === "DELETE") {
      const fora = linhas.filter(casa);
      tabelas[tabela] = linhas.filter((l) => !fora.includes(l));
      return responder(res, 204);
    }

    return responder(res, 405, { message: "método não suportado pelo stub" });
  });

  const porta = await ouvir(servidor);
  return {
    url: `http://127.0.0.1:${porta}`,
    porta,
    tabelas,
    chamadas,
    fechar: () => new Promise((r) => servidor.close(() => r())),
  };
}

// ---------------------------------------------------------------- TutorIA

/** Correção no formato do TutorIA (D04): `competencias` "1".."5" + `pontuacao_total` + `feedback_geral`. */
export const CORRECAO_TUTORIA = {
  competencias: {
    1: { nota: 160, comentario: "Domínio bom da norma; revise a vírgula antes de 'porém'." },
    2: { nota: 160, comentario: "Tema respeitado; a tese aparece logo na introdução." },
    3: { nota: 120, comentario: "Faltou repertório legitimado na defesa do segundo argumento." },
    4: { nota: 160, comentario: "Boa coesão entre os parágrafos, com conectivos variados." },
    5: { nota: 120, comentario: "A proposta de intervenção não detalha o meio nem a finalidade." },
  },
  pontuacao_total: 720,
  feedback_geral: "Texto coerente. Para subir de faixa, detalhe a proposta de intervenção e traga repertório.",
};

/**
 * `modo`: "ok" responde a correção · "erro" responde 500 · "lento" demora `atrasoMs` antes de responder.
 * Troque em runtime: `tutoria.modo = "erro"`.
 */
export async function iniciarTutoria({ modo = "ok", atrasoMs = 1500 } = {}) {
  const estado = { modo, atrasoMs, chamadas: [] };
  const servidor = createServer(async (req, res) => {
    const bruto = await corpoDe(req);
    let corpo = null;
    try {
      corpo = JSON.parse(bruto);
    } catch {}
    estado.chamadas.push({ metodo: req.method, caminho: req.url, corpo });

    if (req.method !== "POST" || req.url !== "/redacao/correcao") return responder(res, 404, { detail: "Not Found" });
    if (estado.modo === "erro") return responder(res, 500, { detail: "falha simulada do TutorIA" });
    if (estado.modo === "lento") await new Promise((r) => setTimeout(r, estado.atrasoMs));
    if (typeof corpo?.essay_theme !== "string" || typeof corpo?.essay_text !== "string") {
      return responder(res, 422, { detail: "essay_theme e essay_text são obrigatórios" });
    }
    return responder(res, 200, CORRECAO_TUTORIA);
  });
  const porta = await ouvir(servidor);
  return Object.assign(estado, {
    url: `http://127.0.0.1:${porta}`,
    porta,
    fechar: () => new Promise((r) => servidor.close(() => r())),
  });
}

// ---------------------------------------------------------------- LiveKit (Twirp JSON)

/** Guarda o que o servidor Next mandou à sala; responde `{}`. Serve SendData (pacote servidor) e os demais RPCs. */
export async function iniciarLivekit() {
  const estado = { chamadas: [] };
  const servidor = createServer(async (req, res) => {
    const bruto = await corpoDe(req);
    let corpo = null;
    try {
      corpo = JSON.parse(bruto);
    } catch {}
    estado.chamadas.push({ metodo: req.method, caminho: req.url, autorizacao: Boolean(req.headers["authorization"]), corpo });
    return responder(res, 200, {});
  });
  const porta = await ouvir(servidor);
  return Object.assign(estado, {
    url: `http://127.0.0.1:${porta}`,
    porta,
    /** Pacotes SendData já decodificados: { room, topic, dados } (dados = JSON do payload, se for JSON). */
    pacotes() {
      return estado.chamadas
        .filter((c) => c.caminho?.endsWith("/SendData"))
        .map((c) => {
          let dados = null;
          try {
            dados = JSON.parse(Buffer.from(c.corpo?.data ?? "", "base64").toString("utf8"));
          } catch {}
          return { room: c.corpo?.room, topic: c.corpo?.topic, dados, bruto: c.corpo };
        });
    },
    fechar: () => new Promise((r) => servidor.close(() => r())),
  });
}
