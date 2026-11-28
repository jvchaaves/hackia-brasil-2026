// V19 · Redação inédita revisada no Meet. Regras puras + orquestração com dependências injetadas,
// para os testes rodarem no `node --test` sem Next nem banco. O que fala com Supabase, LiveKit e
// Recall fica em `aula-banco.ts`; as rotas só ligam as duas pontas.
//
// Fluxo (contrato V19 em docs/plano-caderno.md):
//   POST /api/aulas/<id>/redacao {tema, texto}       → aluno dono da aula → TutorIA → evento privado
//        `aula.redacao_corrigida` {id, tema, texto, correcao} → pacote `{id}` no tópico `redacao`
//        da sala `aula_<id>` → resposta {id, entregue, fonte}.
//   GET  /api/chamada/redacao?aula_id=&id=           → agente recupera o evento (x-chamada-chave).
//   POST /api/chamada/redacao {aula_id}              → bot da aula manda o link no chat do Meet.
import { createHash, timingSafeEqual } from "node:crypto";
import type { CorrecaoRedacao, EntradaCorrecao, FonteCorrecao } from "./tipos";

export const TIPO_EVENTO_REDACAO = "aula.redacao_corrigida";
export const TIPO_EVENTO_LINK = "aula.redacao_link_enviado";
export const TOPICO_REDACAO = "redacao";

/** A redação só entra com a chamada viva (o bot já está ou vai estar na sala). */
export const ESTADOS_COM_CHAMADA = ["aguardando_aluno", "em_andamento", "interrompida"] as const;

export const LIMITES = {
  tema: 300,
  texto: 12_000,
  /** Correções por aula na última hora (cada uma gasta uma chamada ao TutorIA). */
  correcoesPorHora: 5,
  /** Intervalo mínimo entre dois links no chat da mesma aula. */
  intervaloLinkMs: 60_000,
  /** Links por aula, no total. */
  linksPorAula: 5,
  /** Google Meet corta mensagens de chat acima de 500 caracteres (docs do Recall). */
  mensagemChat: 500,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ehUuid = (valor: unknown): valor is string => typeof valor === "string" && UUID.test(valor);

export interface AulaDaRedacao {
  id: string;
  aluno_id: string;
  estado: string;
  recall_bot_id: string | null;
}

export interface Resposta {
  status: number;
  corpo: Record<string, unknown>;
}

const resposta = (status: number, corpo: Record<string, unknown>): Resposta => ({ status, corpo });
const erro = (status: number, codigo: string) => resposta(status, { erro: codigo });

// ---------- Regras puras ----------

const LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Destino aceitável para mandar texto privado do aluno: https, ou http só em localhost (teste local).
 * Sem credenciais na URL.
 */
export function urlComTls(bruta: string | undefined): boolean {
  let url: URL;
  try {
    url = new URL((bruta ?? "").trim());
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && LOCAIS.has(url.hostname);
}

/**
 * Link da página de envio a partir da URL_PUBLICA do servidor (nunca do cliente): só a origem conta,
 * caminho/query da variável são descartados. Produção exige https; http só em localhost fora dela.
 */
export function linkDaRedacao(urlPublica: string | undefined, aulaId: string, producao: boolean): string | null {
  let url: URL;
  try {
    url = new URL((urlPublica ?? "").trim());
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const ok = url.protocol === "https:" || (!producao && url.protocol === "http:" && LOCAIS.has(url.hostname));
  if (!ok) return null;
  return `${url.origin}/aulas/${encodeURIComponent(aulaId)}/redacao`;
}

export function mensagemDoLink(link: string): string {
  const msg = `Para revisarmos sua redação juntos, envie por este link da aula (ele só abre com o seu login): ${link}`;
  return msg.slice(0, LIMITES.mensagemChat);
}

export type CorpoValidado = { ok: true; tema: string; texto: string } | { ok: false; erro: string };

/** Só `{tema, texto}` confirmados pelo aluno; qualquer outro campo (aluno_id, bot, url) é ignorado. */
export function validarCorpo(bruto: unknown): CorpoValidado {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return { ok: false, erro: "json_invalido" };
  const { tema, texto } = bruto as Record<string, unknown>;
  const t = typeof tema === "string" ? tema.trim() : "";
  if (!t) return { ok: false, erro: "tema_obrigatorio" };
  if (t.length > LIMITES.tema) return { ok: false, erro: "tema_longo" };
  // O texto preserva os parágrafos: só tira espaço das pontas.
  const x = typeof texto === "string" ? texto.replace(/\r\n?/g, "\n").trim() : "";
  if (!x) return { ok: false, erro: "texto_obrigatorio" };
  if (x.length > LIMITES.texto) return { ok: false, erro: "texto_longo" };
  return { ok: true, tema: t, texto: x };
}

const resumo = (valor: string) => createHash("sha256").update(valor).digest();

/**
 * Rotas internas da redação: sempre exigem CHAMADA_CHAVE, inclusive em desenvolvimento (o conteúdo é
 * a redação de um aluno). Sem a chave no servidor: 503. Chave errada ou ausente: 401.
 */
export function acessoInterno(chave: string | undefined, recebida: string | null): Resposta | null {
  if (!chave) return erro(503, "chamada_nao_configurada");
  return timingSafeEqual(resumo(recebida ?? ""), resumo(chave)) ? null : erro(401, "nao_autorizado");
}

/** Uma operação por chave de cada vez, no processo (complementa o limite durável no banco). */
export class Trava {
  private ocupadas = new Set<string>();
  pegar(chave: string): boolean {
    if (this.ocupadas.has(chave)) return false;
    this.ocupadas.add(chave);
    return true;
  }
  soltar(chave: string) {
    this.ocupadas.delete(chave);
  }
}

// ---------- Envio pelo aluno ----------

export interface DepsEnvio {
  /** Cookie `aluno_id`, sem fallback de aluno padrão. */
  alunoId: () => Promise<string | null>;
  /** Modo demo sem banco: recusado, para não misturar redações de pessoas diferentes. */
  semBanco: () => boolean;
  buscarAula: (aulaId: string) => Promise<AulaDaRedacao | null>;
  /** Nome do corretor escolhido e a URL dele (só importa para o TutorIA). */
  corretor: () => { nome: string; url?: string };
  correcoesRecentes: (aulaId: string, desdeMs: number) => Promise<number>;
  corrigir: (entrada: EntradaCorrecao) => Promise<CorrecaoRedacao>;
  persistir: (reg: { aula: AulaDaRedacao; tema: string; texto: string; correcao: CorrecaoRedacao }) => Promise<string>;
  /** Pacote `{id}` no tópico `redacao` da sala da aula. true = entregue ao LiveKit. */
  avisarSala: (aulaId: string, id: string) => Promise<boolean>;
  trava: Trava;
  agoraMs?: () => number;
}

/**
 * POST /api/aulas/<id>/redacao. Toda checagem de sessão, posse, estado, TLS e limite acontece antes
 * de chamar o corretor (gastar) ou gravar.
 */
export async function enviarRedacao(deps: DepsEnvio, aulaId: string, corpoBruto: () => Promise<unknown>): Promise<Resposta> {
  if (!ehUuid(aulaId)) return erro(404, "aula_nao_encontrada");
  const aluno = await deps.alunoId();
  if (!aluno) return erro(401, "sem_sessao");
  if (deps.semBanco()) return erro(503, "redacao_requer_banco");

  let bruto: unknown;
  try {
    bruto = await corpoBruto();
  } catch {
    return erro(400, "json_invalido");
  }
  const corpo = validarCorpo(bruto);
  if (!corpo.ok) return erro(400, corpo.erro);

  let aula: AulaDaRedacao | null;
  try {
    aula = await deps.buscarAula(aulaId);
  } catch {
    return erro(503, "banco");
  }
  if (!aula) return erro(404, "aula_nao_encontrada");
  if (aula.aluno_id !== aluno) return erro(403, "outro_aluno");
  if (!(ESTADOS_COM_CHAMADA as readonly string[]).includes(aula.estado)) return erro(409, "aula_fora_da_chamada");

  const corretor = deps.corretor();
  // Limitação aceita na demo (D21): o TutorIA só responde por http. Avisa no log, não bloqueia.
  if (corretor.nome === "tutoria" && !urlComTls(corretor.url)) console.warn("[redacao/aula] TutorIA sem TLS: redação enviada por http (limitação da demo)");

  if (!deps.trava.pegar(aula.id)) return erro(409, "correcao_em_andamento");
  try {
    const agora = (deps.agoraMs ?? Date.now)();
    let recentes: number;
    try {
      recentes = await deps.correcoesRecentes(aula.id, agora - 60 * 60 * 1000);
    } catch {
      return erro(503, "banco");
    }
    if (recentes >= LIMITES.correcoesPorHora) return erro(429, "limite_de_correcoes");

    // corrigirRedacao não lança por rede: esgotado o TutorIA, volta a simulada com fonte própria.
    const correcao = await deps.corrigir({ tema: corpo.tema, texto: corpo.texto });
    let id: string;
    try {
      id = await deps.persistir({ aula, tema: corpo.tema, texto: corpo.texto, correcao });
    } catch {
      return erro(503, "persistencia");
    }
    const entregue = await deps.avisarSala(aula.id, id).catch(() => false);
    const fonte: FonteCorrecao = correcao.fonte;
    return resposta(201, { id, entregue, fonte });
  } finally {
    deps.trava.soltar(aula.id);
  }
}

// ---------- Leitura pelo agente ----------

export interface RedacaoDaAula {
  id: string;
  tema: string;
  texto: string;
  correcao: CorrecaoRedacao;
}

/** Linha de `eventos` do tipo `aula.redacao_corrigida`: a coluna `aula_id` e os `dados`. */
export interface EventoRedacao {
  aula_id: string;
  dados: RedacaoDaAula;
}

export interface DepsLeitura {
  chave: string | undefined;
  /**
   * Sempre filtra por tipo e `aula_id`. Com `id`, também por `dados.id`; sem `id`, o evento mais
   * recente desta aula (só redações enviadas nela, nunca o histórico geral do aluno em `redacoes`).
   */
  buscarRedacao: (aulaId: string, id: string | null) => Promise<EventoRedacao | null>;
}

/**
 * GET /api/chamada/redacao?aula_id=&id=. `id` é opcional: sem ele, a última redação enviada nesta aula
 * (para o agente recuperar quando o aviso `{id}` se perdeu). A resposta é conferida de novo aqui:
 * aula do evento igual à pedida e, com `id`, o mesmo id.
 */
export async function lerRedacao(deps: DepsLeitura, recebida: string | null, aulaId: string | null, id: string | null): Promise<Resposta> {
  const negado = acessoInterno(deps.chave, recebida);
  if (negado) return negado;
  if (!ehUuid(aulaId)) return erro(400, "aula_id");
  const pedido = id === null || id === "" ? null : id;
  if (pedido !== null && !ehUuid(pedido)) return erro(400, "id");
  let ev: EventoRedacao | null;
  try {
    ev = await deps.buscarRedacao(aulaId, pedido);
  } catch {
    return erro(503, "banco");
  }
  const reg = ev?.dados;
  if (!ev || ev.aula_id !== aulaId || !reg || !ehUuid(reg.id) || (pedido !== null && reg.id !== pedido)) {
    return erro(404, "redacao_nao_encontrada");
  }
  return resposta(200, { id: reg.id, tema: reg.tema, texto: reg.texto, correcao: reg.correcao });
}

// ---------- Link no chat do Meet ----------

export type ResultadoChat = { ok: true } | { ok: false; status: number; erro: string };

export interface DepsLink {
  chave: string | undefined;
  producao: boolean;
  urlPublica: string | undefined;
  /** Recall configurado de verdade (não a presença simulada). */
  recallPronto: () => boolean;
  buscarAula: (aulaId: string) => Promise<AulaDaRedacao | null>;
  /** Envios anteriores desta aula: total e instante do último (ms), lidos do banco. */
  linksEnviados: (aulaId: string) => Promise<{ total: number; ultimoMs: number | null }>;
  enviarChat: (botId: string, mensagem: string) => Promise<ResultadoChat>;
  registrarLink: (aulaId: string) => Promise<void>;
  trava: Trava;
  agoraMs?: () => number;
}

/**
 * POST /api/chamada/redacao {aula_id}. O bot e a URL vêm do banco e do ambiente; qualquer `bot_id`,
 * `url` ou `mensagem` no corpo é ignorado.
 */
export async function enviarLink(deps: DepsLink, recebida: string | null, corpoBruto: () => Promise<unknown>): Promise<Resposta> {
  const negado = acessoInterno(deps.chave, recebida);
  if (negado) return negado;

  let bruto: unknown;
  try {
    bruto = await corpoBruto();
  } catch {
    return erro(400, "json_invalido");
  }
  const aulaId = bruto && typeof bruto === "object" && !Array.isArray(bruto) ? (bruto as Record<string, unknown>).aula_id : undefined;
  if (!ehUuid(aulaId)) return erro(400, "aula_id");

  if (!deps.recallPronto()) return erro(503, "recall_nao_configurado");
  const link = linkDaRedacao(deps.urlPublica, aulaId, deps.producao);
  if (!link) return erro(503, "url_publica_invalida");

  let aula: AulaDaRedacao | null;
  try {
    aula = await deps.buscarAula(aulaId);
  } catch {
    return erro(503, "banco");
  }
  if (!aula) return erro(404, "aula_nao_encontrada");
  if (!(ESTADOS_COM_CHAMADA as readonly string[]).includes(aula.estado)) return erro(409, "aula_fora_da_chamada");
  if (!aula.recall_bot_id) return erro(409, "sem_bot");

  if (!deps.trava.pegar(aula.id)) return erro(429, "link_em_envio");
  try {
    let envios: { total: number; ultimoMs: number | null };
    try {
      envios = await deps.linksEnviados(aula.id);
    } catch {
      return erro(503, "banco");
    }
    const agora = (deps.agoraMs ?? Date.now)();
    if (envios.total >= LIMITES.linksPorAula) return erro(429, "limite_de_links");
    if (envios.ultimoMs !== null && agora - envios.ultimoMs < LIMITES.intervaloLinkMs) return erro(429, "link_recente");

    const r = await deps.enviarChat(aula.recall_bot_id, mensagemDoLink(link));
    if (!r.ok) return erro(r.status, r.erro);
    await deps.registrarLink(aula.id).catch(() => undefined);
    return resposta(200, { ok: true, enviado: true });
  } finally {
    deps.trava.soltar(aula.id);
  }
}
