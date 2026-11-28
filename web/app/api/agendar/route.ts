import { after, NextResponse, type NextRequest } from "next/server";
import { processarFilaPreparador } from "@/src/ia/preparador";
import { dispararFila } from "@/src/ia/workers";
import { estourou } from "@/src/lib/ratelimit";
import { alunoIdAtual } from "@/src/lib/sessao";
import { agendar, ErroAgendamento, horarioComoInstante } from "@/src/nucleo/agendamento";

// O preparador roda no after() desta rota (T30): dá tempo para a IA montar o plano.
export const maxDuration = 300;

/** Erros que só esta rota distingue (o núcleo junta os dois em "dados"/"horario"). */
class ErroEntrada extends Error {
  constructor(readonly codigo: "sem_horario" | "data") {
    super(codigo);
  }
}

/** O dia existe no calendário? (31/02 não.) */
function diaExiste(ano: string, mes: string, dia: string): boolean {
  const data = new Date(`${ano}-${mes}-${dia}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === `${ano}-${mes}-${dia}`;
}

type Entrada = { disciplinaId: string; tema: string; horario: string; modo: string };

/** Só lê os campos; a validação fica em `validarEntrada` (o erro precisa saber matéria e tema para devolver o aluno ao passo certo). */
async function lerEntrada(request: NextRequest, json: boolean): Promise<Entrada> {
  const dados = json ? await request.json() as Record<string, unknown> : await request.formData();
  const campo = (chave: string) => {
    const valor = dados instanceof FormData ? dados.get(chave) : dados?.[chave];
    return typeof valor === "string" ? valor.trim() : "";
  };

  // Duas entradas: "horario" ISO (API/datetime-local) ou "dia"+"hora" no padrão BR
  // (dd/mm/aaaa, 24h) do formulário do site.
  let horario = campo("horario");
  if (!horario) {
    const dia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(campo("dia"));
    const hora = /^([01]\d|2[0-3]):[0-5]\d$/.exec(campo("hora"));
    if (dia && hora) horario = `${dia[3]}-${dia[2]}-${dia[1]}T${hora[0]}`;
  }
  return { disciplinaId: campo("disciplina_id"), tema: campo("tema"), horario, modo: campo("modo") || "socratico" };
}

function validarEntrada({ disciplinaId, tema, horario, modo }: Entrada) {
  if (!disciplinaId || !tema || (modo !== "socratico" && modo !== "explicativo")) throw new ErroAgendamento("dados");
  if (!horario) throw new ErroEntrada("sem_horario");
  const data = /^(\d{4})-(\d{2})-(\d{2})T/.exec(horario);
  if (data && !diaExiste(data[1], data[2], data[3])) throw new ErroEntrada("data");
  const instante = horarioComoInstante(horario);
  // Horário que já passou falha aqui, antes de gastar o limite diário de agendamentos.
  if (instante.getTime() <= Date.now()) throw new ErroAgendamento("horario");
  return { disciplinaId, tema, horario: instante, modo } as const;
}

export async function POST(request: NextRequest) {
  const json = (request.headers.get("content-type") ?? "").includes("application/json");
  const voltar = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  // No formulário, o erro devolve o aluno ao passo do horário: matéria e tema voltam na URL.
  let escolhido: { disciplina?: string; tema?: string } = {};
  const falhar = (status: number, erro: string, mensagem?: string) =>
    json
      ? NextResponse.json({ ok: false, erro, ...(mensagem ? { mensagem } : {}) }, { status })
      : voltar(`/marcar?${new URLSearchParams({ ...escolhido, erro })}`);

  const alunoId = await alunoIdAtual();
  if (!alunoId) {
    return json ? falhar(401, "nao_autenticado") : voltar("/entrar");
  }

  let usuario;
  try {
    const entrada = await lerEntrada(request, json);
    escolhido = {
      ...(entrada.disciplinaId ? { disciplina: entrada.disciplinaId } : {}),
      ...(entrada.tema ? { tema: entrada.tema } : {}),
    };
    usuario = validarEntrada(entrada);
  } catch (erro) {
    // A API em JSON mantém os códigos de sempre; os novos são só para a mensagem do formulário.
    if (erro instanceof ErroEntrada) return falhar(400, json ? (erro.codigo === "data" ? "horario" : "dados") : erro.codigo);
    return erro instanceof ErroAgendamento ? falhar(erro.status, erro.codigo) : falhar(400, "dados");
  }

  // T40 (QA F3): 5 agendamentos por dia por aluno (cada um custa Calendar + IA).
  // T50: sem teto de aulas futuras; o aluno marca quantas quiser, dentro desse limite diário.
  if (estourou("agendar", alunoId, request.headers) !== null) {
    return falhar(429, "limite", "Você já marcou muitas aulas hoje. Tente de novo amanhã.");
  }

  try {
    const aula = await agendar({ ...usuario, alunoId, origem: "site" });
    // T30: processa `aula.agendada` já, sem esperar o cron diário. Roda depois da resposta
    // (waitUntil na Vercel) e nunca lança, então não afeta o agendamento.
    after(() => dispararFila("aula.agendada", processarFilaPreparador));
    return json
      ? NextResponse.json({ ok: true, aula_id: aula.id, link: aula.link }, { status: 201 })
      : voltar("/minhas-aulas?agendada=1");
  } catch (erro) {
    if (erro instanceof ErroAgendamento) {
      // Falha do Calendar: o núcleo já marcou a aula como `falhou`. Repassa o código
      // real (antes virava "inserir", que culpava a tabela `aulas`).
      return falhar(erro.status, erro.codigo);
    }
    console.error("[agendar] erro ao acessar o núcleo");
    return falhar(503, "banco");
  }
}
