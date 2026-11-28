// V19 · Rotas internas do agente para a redação da aula. Sempre exigem `x-chamada-chave` igual à
// CHAMADA_CHAVE (sem a chave no servidor: 503, inclusive em desenvolvimento).
//   GET  ?aula_id=<uuid>&id=<uuid> → {id, tema, texto, correcao} do evento `aula.redacao_corrigida`.
//   POST {aula_id}                 → o bot da aula (do banco) manda no chat o link de URL_PUBLICA.
import { enviarLink, lerRedacao } from "@/src/redacao/aula";
import { depsLeitura, depsLink } from "@/src/redacao/aula-banco";

const semCache = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const r = await lerRedacao(depsLeitura(), request.headers.get("x-chamada-chave"), q.get("aula_id"), q.get("id"));
  return Response.json(r.corpo, { status: r.status, headers: semCache });
}

export async function POST(request: Request) {
  const r = await enviarLink(depsLink(), request.headers.get("x-chamada-chave"), () => request.json());
  return Response.json(r.corpo, { status: r.status, headers: semCache });
}
