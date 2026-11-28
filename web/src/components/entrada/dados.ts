import { connection } from "next/server";
import { demoSemBanco } from "@/src/lib/demo";
import { TURMAS, dataset } from "@/src/lib/demo/dados";
import { supabaseServer } from "@/src/lib/supabase";

// T48 · O que o cartão do aluno mostra em /entrar além do nome: a série da turma
// e se já existe aula entregue para rever. É só enfeite da lista: se a leitura
// falhar, o cartão sai só com o nome e o login segue igual. Nunca traz e-mail.

export interface DetalhesAlunos {
  /** turma_id → "2º EM · manhã" */
  series: Map<string, string>;
  /** ids dos alunos com pelo menos uma aula `entregue` */
  comAulaEntregue: Set<string>;
}

type Turma = { id: string; serie: string; turno: string | null };

function rotuloTurma(t: Turma): string {
  return [t.serie, t.turno].filter(Boolean).join(" · ");
}

export async function detalhesDosAlunos(): Promise<DetalhesAlunos> {
  const vazio: DetalhesAlunos = { series: new Map(), comAulaEntregue: new Set() };
  if (demoSemBanco()) {
    await connection();
    return {
      series: new Map(TURMAS.map((t) => [t.id, rotuloTurma(t)])),
      comAulaEntregue: new Set(
        dataset().AULAS.filter((a) => a.estado === "entregue").map((a) => a.aluno_id),
      ),
    };
  }
  try {
    const banco = supabaseServer();
    const [turmas, aulas] = await Promise.all([
      banco.from("turmas").select("id, serie, turno").limit(200),
      banco.from("aulas").select("aluno_id").eq("estado", "entregue").limit(500),
    ]);
    return {
      series: new Map(((turmas.data ?? []) as Turma[]).map((t) => [t.id, rotuloTurma(t)])),
      comAulaEntregue: new Set(
        ((aulas.data ?? []) as { aluno_id: string }[]).map((a) => a.aluno_id),
      ),
    };
  } catch {
    return vazio;
  }
}
