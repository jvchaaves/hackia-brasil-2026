// T40 · Rate-limit das rotas de custo (QA F3/F4, issue #7).
//
// Janela fixa em memória: Map<chave, {count, reset}>. ATENÇÃO: o estado é por instância
// (cada lambda da Vercel tem o seu, e some no cold start), então o limite real pode ser
// N× maior com N instâncias quentes. Para a demo isso basta: corta loop/abuso óbvio de um
// cliente sem infraestrutura nova. Em produção, trocar por Redis/Upstash ou uma tabela.

const DIA = 24 * 60 * 60 * 1000;
const HORA = 60 * 60 * 1000;

/** Limites por rota (T40). `janelaMs` é janela fixa a partir da 1ª chamada. */
export const LIMITES = {
  agendar: { max: 5, janelaMs: DIA },
  conversa: { max: 30, janelaMs: HORA },
  material: { max: 10, janelaMs: DIA },
  transcricao: { max: 10, janelaMs: DIA },
  redacaoCorrecao: { max: 15, janelaMs: DIA },
  redacaoOcr: { max: 15, janelaMs: DIA },
  professorCronograma: { max: 20, janelaMs: DIA },
} as const;

/** Teto de aulas futuras (agendada/preparada/aguardando_aluno) por aluno. */
export const MAX_AULAS_FUTURAS = 4;

const baldes = new Map<string, { count: number; reset: number }>();
/** Teto de chaves guardadas: acima disso, limpa as vencidas (evita crescer sem fim). */
const MAX_CHAVES = 10_000;

/**
 * Conta uma chamada para `chave`. true = passou; false = estourou o limite da janela.
 * `agora` só existe para teste.
 */
export function limite(chave: string, max: number, janelaMs: number, agora = Date.now()): boolean {
  let b = baldes.get(chave);
  if (!b || agora >= b.reset) {
    if (baldes.size >= MAX_CHAVES) {
      for (const [k, v] of baldes) if (agora >= v.reset) baldes.delete(k);
    }
    b = { count: 0, reset: agora + janelaMs };
    baldes.set(chave, b);
  }
  if (b.count >= max) return false;
  b.count++;
  return true;
}

/** Segundos até a janela de `chave` reabrir (para o header Retry-After). */
export function segundosParaReabrir(chave: string, agora = Date.now()): number {
  const b = baldes.get(chave);
  return b ? Math.max(1, Math.ceil((b.reset - agora) / 1000)) : 1;
}

/** Só para teste. */
export function zerarLimites(): void {
  baldes.clear();
}

/** IP do cliente (1º de x-forwarded-for, que a Vercel preenche), ou "anonimo". */
export function ipDe(headers: Headers): string {
  const xff = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xff || headers.get("x-real-ip")?.trim() || "anonimo";
}

export const MENSAGEM_LIMITE =
  "Você usou bastante esse recurso por agora. Espere um pouco e tente de novo.";

/**
 * Conta uma chamada do limite `nome` para a identidade (aluno_id; sem ele, o IP).
 * Devolve null se passou, ou os segundos até reabrir (para o Retry-After) se estourou.
 */
export function estourou(nome: keyof typeof LIMITES, alunoId: string | null, headers: Headers): number | null {
  const { max, janelaMs } = LIMITES[nome];
  const chave = `${nome}:${alunoId ? `aluno:${alunoId}` : `ip:${ipDe(headers)}`}`;
  if (limite(chave, max, janelaMs)) return null;
  console.warn(`[ratelimit] ${chave} estourou ${max} por ${Math.round(janelaMs / 60000)} min`);
  return segundosParaReabrir(chave);
}

/** Resposta padrão do estouro: 429 {ok:false, erro:"limite", mensagem}. */
export function resposta429(retryAfter: number, mensagem = MENSAGEM_LIMITE): Response {
  return Response.json(
    { ok: false, erro: "limite", mensagem },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
  );
}

/** Atalho: null se passou, ou a Response 429 pronta. */
export function checarLimite(nome: keyof typeof LIMITES, alunoId: string | null, headers: Headers): Response | null {
  const espera = estourou(nome, alunoId, headers);
  return espera === null ? null : resposta429(espera);
}
