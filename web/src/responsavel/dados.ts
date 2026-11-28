import "server-only";
import { z } from "zod";
import { supabaseServer } from "@/src/lib/supabase";
import { cancelar } from "@/src/nucleo/agendamento";

type Filho = { id: string; nome: string };
type Vinculo = { alunos: Filho };
type AulaResponsavel = { id: string; tema: string; horario: string; estado: string; disciplinas: { nome: string } };
type Resposta = { aula_id: string; correta: boolean | null };
type Duvida = { topico: string; nota: string };
type Fala = { quem: string; texto: string; instante_ms: number };
type Artefato = { tipo: string; conteudo: unknown };

const colunasAula = "id, tema, horario, estado, disciplinas(nome)";

export async function filhosDoResponsavel(responsavelId: string) {
  const { data, error } = await supabaseServer().from("responsaveis_alunos")
    .select("alunos(id, nome)").eq("responsavel_id", responsavelId)
    .overrideTypes<Vinculo[], { merge: false }>();
  if (error) throw error;
  return data.map(v => v.alunos).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function filhoDoResponsavel(responsavelId: string, alunoId: string) {
  const { data, error } = await supabaseServer().from("responsaveis_alunos")
    .select("alunos(id, nome)").eq("responsavel_id", responsavelId).eq("aluno_id", alunoId)
    .maybeSingle<Vinculo>();
  if (error) throw error;
  return data?.alunos ?? null;
}

async function permissoes(responsavelId: string, alunoId: string) {
  const db = supabaseServer();
  const agora = new Date().toISOString();
  const [registro, efetivo] = await Promise.all([
    db.from("consentimentos").select("criado_em, valido_ate").eq("aluno_id", alunoId)
      .eq("responsavel_id", responsavelId).is("revogado_em", null).lte("criado_em", agora)
      .contains("escopo", ["uso", "gravacao", "transcricao"]).or(`valido_ate.is.null,valido_ate.gt.${agora}`)
      .order("criado_em", { ascending: false }).limit(1).maybeSingle(),
    db.rpc("consentimento_valido", { aluno_id: alunoId }),
  ]);
  if (registro.error) throw registro.error;
  if (efetivo.error) throw efetivo.error;
  return { registro: registro.data, efetivo: Boolean(efetivo.data), podeLer: Boolean(registro.data && efetivo.data) };
}

export async function painelDoFilho(responsavelId: string, alunoId: string) {
  const filho = await filhoDoResponsavel(responsavelId, alunoId);
  if (!filho) return null;
  const db = supabaseServer();
  const [aulas, autorizacao] = await Promise.all([
    db.from("aulas").select(colunasAula).eq("aluno_id", alunoId)
      .order("horario", { ascending: false }).limit(50).overrideTypes<AulaResponsavel[], { merge: false }>(),
    permissoes(responsavelId, alunoId),
  ]);
  if (aulas.error) throw aulas.error;
  let respostas: Resposta[] = [];
  let duvidas: Duvida[] = [];
  if (autorizacao.podeLer && aulas.data.length) {
    const ids = aulas.data.map(a => a.id);
    const [treino, anotacoes] = await Promise.all([
      db.from("exercicios_respostas").select("aula_id, correta").eq("aluno_id", alunoId)
        .in("aula_id", ids).overrideTypes<Resposta[], { merge: false }>(),
      db.from("aula_duvidas").select("topico, nota").in("aula_id", ids)
        .order("criado_em", { ascending: false }).limit(5).overrideTypes<Duvida[], { merge: false }>(),
    ]);
    if (treino.error) throw treino.error;
    if (anotacoes.error) throw anotacoes.error;
    respostas = treino.data;
    duvidas = anotacoes.data;
  }
  return { filho, aulas: aulas.data, autorizacao, respostas, duvidas };
}

export async function aulaDoFilho(responsavelId: string, alunoId: string, aulaId: string) {
  const filho = await filhoDoResponsavel(responsavelId, alunoId);
  if (!filho) return null;
  const db = supabaseServer();
  const [resultado, autorizacao] = await Promise.all([
    db.from("aulas").select(colunasAula).eq("id", aulaId).eq("aluno_id", filho.id).maybeSingle<AulaResponsavel>(),
    permissoes(responsavelId, filho.id),
  ]);
  if (resultado.error) throw resultado.error;
  if (!resultado.data) return null;
  const aula = resultado.data;
  if (!autorizacao.podeLer) return { aula, filho, autorizacao, artefatos: [], transcricao: [] };
  const [materiais, falas] = await Promise.all([
    db.from("aula_artefatos").select("tipo, conteudo").eq("aula_id", aulaId)
      .in("tipo", ["topicos", "resumo"]).overrideTypes<Artefato[], { merge: false }>(),
    db.from("aula_transcricao").select("quem, texto, instante_ms").eq("aula_id", aulaId)
      .order("instante_ms").overrideTypes<Fala[], { merge: false }>(),
  ]);
  if (materiais.error) throw materiais.error;
  if (falas.error) throw falas.error;
  return { aula, filho, autorizacao, artefatos: materiais.data, transcricao: falas.data };
}

export async function cancelarCalendarioDaRevogacao(aulaId: string, alunoId: string) {
  const db = supabaseServer();
  const { data, error } = await db.from("aulas").select("calendar_event_id, sala")
    .eq("id", aulaId).eq("aluno_id", alunoId).eq("estado", "cancelada").maybeSingle();
  if (error) throw error;
  if (data && (data.sala === "meet" || data.calendar_event_id)) await cancelar(aulaId, alunoId);
}

export async function alterarConsentimento(responsavelId: string, alunoId: string, aceito: boolean) {
  const db = supabaseServer();
  const { data, error } = await db.rpc("registrar_consentimento_responsavel", {
    p_responsavel_id: responsavelId, p_aluno_id: alunoId, p_aceito: aceito,
  });
  if (error) throw error;
  for (const aulaId of z.array(z.uuid()).parse(data)) {
    try {
      await cancelarCalendarioDaRevogacao(aulaId, alunoId);
      const evento = await db.from("eventos").update({ whatsapp_processado_em: new Date().toISOString() })
        .eq("tipo", "aula.cancelada").eq("aula_id", aulaId)
        .contains("dados", { origem_cancelamento: "revogacao_responsavel" });
      if (evento.error) throw evento.error;
    } catch {
      // A fila do WhatsApp também tenta remover o convite quando o Calendar voltar.
      console.warn("[responsavel] Calendar pendente para aula cancelada", aulaId);
    }
  }
}
