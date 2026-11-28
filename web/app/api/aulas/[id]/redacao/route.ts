// V19 · POST /api/aulas/<id>/redacao {tema, texto} → 201 {id, entregue, fonte}.
// Sessão: só o cookie `aluno_id` (sem aluno padrão do modo demo) e dono da aula; aula com chamada viva.
// Erros: {erro} com 400, 401, 403, 404, 409, 429 e 503. Regras em src/redacao/aula.ts.
import { enviarRedacao } from "@/src/redacao/aula";
import { depsEnvio } from "@/src/redacao/aula-banco";

export const maxDuration = 180; // o TutorIA pode levar até 120 s

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await enviarRedacao(depsEnvio(), id, () => request.json());
  return Response.json(r.corpo, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
