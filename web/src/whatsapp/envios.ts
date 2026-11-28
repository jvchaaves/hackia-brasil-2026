import { supabaseServer } from "@/src/lib/supabase";
import { FUSO_ESCOLA, horarioComoInstante } from "@/src/nucleo/agendamento";
import { contextoDaSemana, contextoRecente, horariosLivres } from "@/src/nucleo/consultas";
import { cancelarCalendarioDaRevogacao } from "@/src/responsavel/dados";
import { contatosDaAula, telefoneE164, type AlunoWhatsApp } from "./contatos";
import { prepararConvites, prepararResumos } from "./responsaveis";
import { duracaoRevisao, intervaloRevisao, perguntasDeRevisao } from "./revisao-espacada";
import { dataEscola, horarioEscola } from "./triagem";

const eventosWhatsApp = ["aula.agendada", "aula.entregue", "aula.falhou", "aula.ausente", "aula.alerta_responsavel", "aula.cancelada"];
const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_ESCOLA, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

type Aula = { id: string; aluno_id: string; estado: string; horario: string; tema: string; link: string | null; origem: string };
type Envio = { chave: string; telefone: string; corpo: string };

export async function enfileirar(
  chave: string, telefones: string[], corpo: string, alunoId: string,
  opcoes: {
    aulaId?: string; horario?: string; exigeConsentimento?: boolean; responsavelId?: string; expiraEm?: string;
  } = {},
) {
  const pendentes = [...new Set(telefones)].map(telefone => ({
    chave: `${chave}:${telefone}`, telefone, corpo, aluno_id: alunoId,
    aula_id: opcoes.aulaId ?? null,
    horario_da_aula: opcoes.horario ?? null,
    exige_consentimento: opcoes.exigeConsentimento ?? true,
    ...(opcoes.responsavelId ? { responsavel_id: opcoes.responsavelId } : {}),
    ...(opcoes.expiraEm ? { expira_em: opcoes.expiraEm } : {}),
  }));
  if (!pendentes.length) return;
  const { error } = await supabaseServer().from("whatsapp_envios")
    .upsert(pendentes, { onConflict: "chave", ignoreDuplicates: true });
  if (error) throw error;
}

async function alunoDaAula(aula: Pick<Aula, "aluno_id">) {
  const { data, error } = await supabaseServer().from("whatsapp_alunos")
    .select("*").eq("id", aula.aluno_id).single<AlunoWhatsApp>();
  if (error) throw error;
  return data;
}

function urlAulas(caminho: string) {
  const base = process.env.WHATSAPP_SITE_URL;
  return base ? ` ${new URL(caminho, base)}` : " Abra o site do tutor.";
}

async function topicosDaAula(aulaId: string) {
  const { data, error } = await supabaseServer().from("aula_artefatos").select("conteudo")
    .eq("aula_id", aulaId).eq("tipo", "topicos").maybeSingle();
  if (error) throw error;
  const topicos: unknown = data?.conteudo?.topicos;
  if (!Array.isArray(topicos)) return "";
  return topicos.flatMap(t => {
    const topico = typeof t === "string" ? t : t?.titulo ?? t?.topico;
    return typeof topico === "string" ? [topico.slice(0, 150)] : [];
  }).slice(0, 3).join("\n");
}

async function avisarEvento(
  evento: { tipo: string; dados: Record<string, unknown> | null; id: string; criado_em: string },
  aula: Aula,
) {
  if (evento.tipo === "aula.cancelada") {
    if (evento.dados?.origem_cancelamento === "revogacao_responsavel") {
      await cancelarCalendarioDaRevogacao(aula.id, aula.aluno_id);
    }
    return;
  }
  if (evento.tipo === "aula.agendada" && (aula.origem === "whatsapp" || !aula.link
    || !["agendada", "preparada"].includes(aula.estado) || Date.parse(aula.horario) <= Date.now())) return;
  if (evento.tipo === "aula.falhou" && Date.now() - Date.parse(evento.criado_em) > 2 * 60 * 60 * 1000) return;
  const aluno = await alunoDaAula(aula);
  const contatos = await contatosDaAula(aluno);
  let numeros = contatos.destinatarios;
  let corpo: string;
  switch (evento.tipo) {
    case "aula.agendada":
      corpo = `Aula de ${aluno.nome} confirmada: ${aula.tema}, ${horarioEscola.format(new Date(aula.horario))}. Meet: ${aula.link}`;
      break;
    case "aula.entregue": {
      const topicos = await topicosDaAula(aula.id);
      const portal = aluno.pelo_responsavel ? `/responsavel/${aluno.id}/${aula.id}` : `/aulas/${aula.id}`;
      corpo = `A aula de ${aula.tema} está no site.${topicos ? `\n${topicos}\n` : ""}${urlAulas(portal)}`;
      break;
    }
    case "aula.falhou":
      corpo = `Tivemos um problema com a aula de ${aula.tema}. Quer marcar outro horário?`;
      break;
    case "aula.ausente":
      numeros = [...numeros, ...contatos.responsaveis];
      corpo = `O tutor esperou 15 minutos pela aula de ${aluno.nome}. Quer remarcar?`;
      break;
    case "aula.alerta_responsavel": {
      const escola = telefoneE164(aluno.telefone_escola);
      numeros = escola ? [...contatos.responsaveis, escola] : contatos.responsaveis;
      const tipo = evento.dados?.tipo;
      // Somente categorias reconhecidas seguem para o WhatsApp.
      const categorias: Record<string, string> = {
        risco: "risco", seguranca: "segurança", sofrimento: "sofrimento",
        autolesao: "autolesão", violencia: "violência",
      };
      const categoria = typeof tipo === "string" && Object.hasOwn(categorias, tipo) ? categorias[tipo] : "acompanhamento";
      corpo = `Alerta de ${categoria} na aula de ${aluno.nome}, às ${horarioEscola.format(new Date(evento.criado_em))}. Converse com o aluno.`;
      break;
    }
    default: return;
  }
  await enfileirar(`evento:${evento.id}`, numeros, corpo, aluno.id, {
    aulaId: aula.id, horario: evento.tipo === "aula.agendada" ? aula.horario : undefined,
  });
}

async function prepararEventos() {
  const db = supabaseServer();
  const { data, error } = await db.from("eventos").select("id, aula_id, tipo, dados, criado_em")
    .in("tipo", eventosWhatsApp).is("whatsapp_processado_em", null).order("criado_em").limit(30);
  if (error) throw error;
  for (const evento of data) {
    try {
      const aula = await db.from("aulas").select("id, aluno_id, tema, horario, estado, link, origem")
        .eq("id", evento.aula_id).maybeSingle<Aula>();
      if (aula.error) throw aula.error;
      if (aula.data) await avisarEvento(evento, aula.data);
      const atualizado = await db.from("eventos").update({ whatsapp_processado_em: new Date().toISOString() })
        .eq("id", evento.id);
      if (atualizado.error) throw atualizado.error;
    } catch {
      console.error("[whatsapp] falha ao preparar evento", evento.id);
    }
  }
}

async function prepararLembretes(agora: Date) {
  const db = supabaseServer();
  const { data, error } = await db.from("aulas").select("id, aluno_id, tema, horario, estado, link, origem")
    .in("estado", ["agendada", "preparada"]).gt("horario", agora.toISOString())
    .lte("horario", new Date(agora.getTime() + 10 * 60_000).toISOString())
    .not("link", "is", null).overrideTypes<Aula[], { merge: false }>();
  if (error) throw error;
  for (const aula of data) {
    const aluno = await alunoDaAula(aula);
    const { destinatarios } = await contatosDaAula(aluno);
    await enfileirar(
      `lembrete:${aula.id}:${aula.horario}`, destinatarios,
      `A aula de ${aula.tema} é às ${horarioEscola.format(new Date(aula.horario))}. Meet: ${aula.link}`,
      aluno.id, { aulaId: aula.id, horario: aula.horario },
    );
  }
}

async function podeConvidar(telefone: string, hoje: string, agora: Date) {
  const db = supabaseServer();
  const [ultimoContato, convites] = await Promise.all([
    db.from("whatsapp_conversas").select("ultima_mensagem").eq("telefone", telefone).maybeSingle(),
    db.from("whatsapp_envios").select("criado_em, enviado_em").eq("telefone", telefone)
      .like("chave", "revisao:%").order("criado_em", { ascending: false }).limit(3),
  ]);
  if (ultimoContato.error || convites.error) throw new Error("controle de mensagens proativas");
  const ultimo = convites.data[0];
  if (!ultimo) return true;
  if (dataEscola.format(new Date(ultimo.criado_em)) === hoje) return false;
  const respondeuEm = Date.parse(ultimoContato.data?.ultima_mensagem ?? "");
  const ignorados = convites.data.filter(c => c.enviado_em && !(Date.parse(c.enviado_em) < respondeuEm));
  return ignorados.length < 3 || agora.getTime() - Date.parse(ultimo.criado_em) >= 7 * 86_400_000;
}

async function prepararRevisao(agora: Date) {
  const hoje = dataEscola.format(agora);
  const dia = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  const hora = relogio.format(agora);
  const fimDasAulas = process.env.WHATSAPP_HORA_ESCOLA ?? "18:00";
  if (dia === 6 || (dia === 0 ? hora < "15:00" : hora < fimDasAulas)) return;
  const db = supabaseServer();
  const { data: alunos, error } = await db.from("whatsapp_alunos").select("*").order("id")
    .overrideTypes<AlunoWhatsApp[], { merge: false }>();
  if (error) throw error;
  for (const aluno of alunos) {
    const consentimento = await db.rpc("consentimento_valido", { aluno_id: aluno.id });
    if (consentimento.error) throw consentimento.error;
    if (!consentimento.data) continue;
    const contato = await contatosDaAula(aluno);
    const telefones = [];
    for (const telefone of contato.destinatarios) {
      if (await podeConvidar(telefone, hoje, agora)) telefones.push(telefone);
    }
    if (!telefones.length) continue;
    const semana = await contextoDaSemana(aluno.id, agora);
    const duvidas = await db.from("aula_duvidas").select("topico, aulas!inner(aluno_id)")
      .eq("aulas.aluno_id", aluno.id).order("criado_em", { ascending: false }).limit(12);
    if (duvidas.error) throw duvidas.error;
    const materias = await Promise.all(semana.map(async ({ id, nome, topicos }) => {
      const agenda = await contextoRecente(aluno.id, id, agora);
      const prova = agenda.find(item => item.prova && item.data >= hoje);
      const duvida = topicos.find(t => duvidas.data.some(d => d.topico.toLowerCase() === t.topico.toLowerCase()));
      return { descricao: `${duvida?.topico ?? topicos.at(-1)?.topico} em ${nome}`, prioridade: prova ? 0 : duvida ? 1 : 2 };
    }));
    const temas = materias.sort((a, b) => a.prioridade - b.prioridade).slice(0, 2).map(t => t.descricao);
    if (!temas.length) continue;
    const amanha = dataEscola.format(new Date(horarioComoInstante(`${hoje}T12:00`).getTime() + 86_400_000));
    const livres = await horariosLivres(aluno.id, amanha, agora);
    const preferido = horarioComoInstante(`${amanha}T19:00`).toISOString();
    const horario = livres.includes(preferido) ? preferido : livres[0];
    const sugestao = horario ? ` Tenho horário em ${horarioEscola.format(new Date(horario))}.` : "";
    await enfileirar(
      `revisao:${hoje}`, telefones,
      `A turma de ${aluno.nome} estudou ${temas.join(" e ")} esta semana. Quer marcar uma revisão?${sugestao}`,
      aluno.id,
    );
  }
}

type Conclusao = {
  id: string;
  criado_em: string;
  aulas: { id: string; aluno_id: string; tema: string; plano: unknown };
};

async function prepararPerguntasDaAula({ id, criado_em, aulas: aula }: Conclusao, agora: Date) {
  const db = supabaseServer();
  const consentimento = await db.rpc("consentimento_valido", { aluno_id: aula.aluno_id });
  if (consentimento.error) throw consentimento.error;
  if (!consentimento.data) return;

  const { telefoneAluno, vinculos } = await contatosDaAula(await alunoDaAula(aula));
  const destinatarios: { telefone: string; responsavelId?: string }[] = telefoneAluno ? [{ telefone: telefoneAluno }] : [];
  if (!telefoneAluno) {
    for (const vinculo of vinculos) {
      const aceite = await db.rpc("consentimento_do_responsavel", {
        p_aluno_id: aula.aluno_id,
        p_responsavel_id: vinculo.responsavelId,
      });
      if (aceite.error) throw aceite.error;
      if (aceite.data) destinatarios.push(vinculo);
    }
  }
  if (!destinatarios.length) return;

  const exercicios = await db.from("aula_artefatos").select("conteudo")
    .eq("aula_id", aula.id).eq("tipo", "exercicios").maybeSingle();
  if (exercicios.error) throw exercicios.error;
  const perguntas = perguntasDeRevisao(aula.tema, aula.plano, exercicios.data?.conteudo);
  const corpo = "Hora de relembrar a última aula! Tente responder com suas palavras:\n"
    + perguntas.map((pergunta, i) => `${i + 1}. ${pergunta}`).join("\n");
  const chave = `revisao-espacada:${aula.id}`;
  const expiraEm = new Date(Date.parse(criado_em) + intervaloRevisao + duracaoRevisao).toISOString();
  for (const { telefone, responsavelId } of destinatarios) {
    await enfileirar(chave, [telefone], corpo, aula.aluno_id, { aulaId: aula.id, expiraEm, responsavelId });
  }
  const atualizado = await db.from("eventos").update({ whatsapp_processado_em: agora.toISOString() })
    .eq("id", id).is("whatsapp_processado_em", null);
  if (atualizado.error) throw atualizado.error;
}

async function prepararRevisaoEspacada(agora: Date) {
  const limite = agora.getTime() - intervaloRevisao;
  const { data, error } = await supabaseServer().from("eventos")
    .select("id, criado_em, aulas!inner(id, aluno_id, tema, plano)")
    .eq("tipo", "aula.concluida").is("whatsapp_processado_em", null)
    .in("aulas.estado", ["concluida", "entregue"])
    .gt("criado_em", new Date(limite - duracaoRevisao).toISOString())
    .lte("criado_em", new Date(limite).toISOString())
    .order("criado_em").overrideTypes<Conclusao[], { merge: false }>();
  if (error) throw error;
  for (const evento of data) {
    try {
      await prepararPerguntasDaAula(evento, agora);
    } catch {
      console.error("[whatsapp] falha ao preparar revisão espaçada", evento.id);
    }
  }
}

export async function buscarEnvios() {
  const agora = new Date();
  await Promise.all(Object.entries({
    eventos: prepararEventos(),
    lembretes: prepararLembretes(agora),
    revisao: prepararRevisao(agora),
    revisaoEspacada: prepararRevisaoEspacada(agora),
    convites: prepararConvites(agora, enfileirar),
    resumos: prepararResumos(agora, enfileirar),
  }).map(async ([rotina, tarefa]) => {
    try {
      await tarefa;
    } catch {
      console.error("[whatsapp] rotina indisponível:", rotina);
    }
  }));
  const { data, error } = await supabaseServer().rpc("whatsapp_buscar_envios")
    .overrideTypes<Envio[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function confirmarEnvio(chave: string) {
  const dados: { enviado_em: string; corpo?: string } = { enviado_em: new Date().toISOString() };
  if (chave.startsWith("consentimento:")) dados.corpo = "Convite de consentimento enviado.";
  if (chave.startsWith("resumo:")) dados.corpo = "Resumo semanal enviado.";
  if (chave.startsWith("revisao-espacada:")) dados.corpo = "Revisão espaçada enviada.";
  const { error } = await supabaseServer().from("whatsapp_envios")
    .update(dados).eq("chave", chave).is("enviado_em", null);
  if (error) throw error;
}
