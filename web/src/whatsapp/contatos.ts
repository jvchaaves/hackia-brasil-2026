import { supabaseServer } from "@/src/lib/supabase";

export type AlunoWhatsApp = {
  id: string;
  nome: string;
  telefone_whatsapp: string | null;
  telefone_escola: string | null;
  pelo_responsavel: boolean;
};

export function telefoneE164(valor: string | null) {
  if (!valor) return null;
  const digitos = valor.replace(/[^0-9]/g, "");
  return /^[1-9][0-9]{7,14}$/.test(digitos) ? `+${digitos}` : null;
}

export async function identificarContato(telefone: string) {
  const db = supabaseServer();
  const [aluno, responsavel] = await Promise.all([
    db.from("whatsapp_alunos").select("*").eq("telefone_whatsapp", telefone)
      .maybeSingle<AlunoWhatsApp>(),
    db.from("responsaveis").select("id").eq("telefone_whatsapp", telefone).maybeSingle(),
  ]);
  if (aluno.error || responsavel.error) throw new Error("consulta de contato");
  if (responsavel.data) {
    const vinculos = await db.from("responsaveis_alunos").select("aluno_id")
      .eq("responsavel_id", responsavel.data.id);
    if (vinculos.error) throw vinculos.error;
    const ids = vinculos.data.map(v => v.aluno_id);
    if (!ids.length) return { alunos: [], responsavelId: responsavel.data.id, menor: false };
    const { data, error } = await db.from("whatsapp_alunos").select("*").in("id", ids)
      .order("nome").order("id").overrideTypes<AlunoWhatsApp[], { merge: false }>();
    if (error) throw error;
    return { alunos: data, responsavelId: responsavel.data.id as string, menor: false };
  }
  const registro = aluno.data;
  return {
    alunos: registro && !registro.pelo_responsavel ? [registro] : [],
    responsavelId: null,
    menor: registro?.pelo_responsavel ?? false,
  };
}

export async function contatosDaAula(aluno: AlunoWhatsApp) {
  const db = supabaseServer();
  const { data, error } = await db.from("responsaveis_alunos")
    .select("responsavel_id, responsaveis(telefone_whatsapp)").eq("aluno_id", aluno.id)
    .overrideTypes<{ responsavel_id: string; responsaveis: { telefone_whatsapp: string | null } | null }[], { merge: false }>();
  if (error) throw error;
  const vinculos = data.flatMap(vinculo => {
    const telefone = telefoneE164(vinculo.responsaveis?.telefone_whatsapp ?? null);
    return telefone ? [{ telefone, responsavelId: vinculo.responsavel_id }] : [];
  });
  const responsaveis = vinculos.map(vinculo => vinculo.telefone);
  const telefone = telefoneE164(aluno.telefone_whatsapp);
  const telefoneAluno = aluno.pelo_responsavel ? null : telefone;
  const destinatarios = telefoneAluno ? [telefoneAluno] : responsaveis;
  return { destinatarios, responsaveis, vinculos, telefoneAluno };
}
