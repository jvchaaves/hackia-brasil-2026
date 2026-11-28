import { NextResponse, type NextRequest } from "next/server";
import { alunoIdAtual } from "@/src/lib/sessao";
import { agendar, ErroAgendamento, horarioComoInstante } from "@/src/nucleo/agendamento";

async function lerEntrada(request: NextRequest, json: boolean) {
  const dados = json ? await request.json() as Record<string, unknown> : await request.formData();
  const campo = (chave: string) => {
    const valor = dados instanceof FormData ? dados.get(chave) : dados?.[chave];
    return typeof valor === "string" ? valor.trim() : "";
  };

  const disciplinaId = campo("disciplina_id");
  const tema = campo("tema");
  const horario = campo("horario");
  const modo = campo("modo") || "socratico";
  if (!disciplinaId || !tema || !horario || (modo !== "socratico" && modo !== "explicativo")) {
    throw new ErroAgendamento("dados");
  }
  return { disciplinaId, tema, horario: horarioComoInstante(horario), modo } as const;
}

export async function POST(request: NextRequest) {
  const json = (request.headers.get("content-type") ?? "").includes("application/json");
  const voltar = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  const falhar = (status: number, erro: string, erroForm = erro) =>
    json ? NextResponse.json({ ok: false, erro }, { status }) : voltar(`/marcar?erro=${erroForm}`);

  const alunoId = await alunoIdAtual();
  if (!alunoId) {
    return json ? falhar(401, "nao_autenticado") : voltar("/entrar");
  }

  let usuario;
  try {
    usuario = await lerEntrada(request, json);
  } catch (erro) {
    return erro instanceof ErroAgendamento ? falhar(erro.status, erro.codigo) : falhar(400, "dados");
  }

  try {
    const aula = await agendar({ ...usuario, alunoId, origem: "site" });
    return json
      ? NextResponse.json({ ok: true, aula_id: aula.id, link: aula.link }, { status: 201 })
      : voltar("/minhas-aulas?agendada=1");
  } catch (erro) {
    if (erro instanceof ErroAgendamento) {
      // O formulário já tem tratamento para falhas de inserção.
      return falhar(erro.status, erro.codigo, erro.codigo === "calendario" ? "inserir" : erro.codigo);
    }
    console.error("[agendar] erro ao acessar o núcleo");
    return falhar(503, "banco");
  }
}
