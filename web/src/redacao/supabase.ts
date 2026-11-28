// Acesso ao Supabase da tela/rota de redação. Tudo defensivo: tabela ou env
// ausente vira log + continua, nunca derruba a correção.

import { demoSemBanco } from "@/src/lib/demo";
import { alunoIdAtual, exigirAlunoId } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import type { CorrecaoRedacao } from "./tipos";

/**
 * Aluno da requisição (T25, revisão #7): SÓ o cookie `aluno_id` — nada de
 * parâmetro na query/body nem "primeiro aluno do banco". Sem cookie → null
 * (a rota responde 401). Modo demo sem banco (T21): mesma regra das telas,
 * `exigirAlunoId()` (cookie de aluno demo ou a aluna padrão).
 */
export async function alunoDaSessao(): Promise<string | null> {
  return demoSemBanco() ? exigirAlunoId() : alunoIdAtual();
}

/**
 * Insere em `redacoes` (aluno_id, tema, texto, correcao — migration do núcleo).
 * Devolve o id inserido ou null se não persistiu (modo demo, banco fora; log no servidor).
 */
export async function salvarRedacao(reg: {
  alunoId: string;
  tema: string;
  texto: string;
  correcao: CorrecaoRedacao;
}): Promise<string | null> {
  if (demoSemBanco()) return null; // sem banco: a correção volta, só não é guardada
  try {
    const { data, error } = await supabaseServer()
      .from("redacoes")
      .insert({ aluno_id: reg.alunoId, tema: reg.tema, texto: reg.texto, correcao: reg.correcao })
      .select("id")
      .maybeSingle();
    if (error) {
      console.warn(`[redacao] insert em redacoes falhou: ${error.message}`);
      return null;
    }
    return (data?.id as string | undefined) ?? null;
  } catch (e) {
    console.warn(`[redacao] Supabase indisponível ao salvar: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

export interface RedacaoRegistro {
  id: string;
  tema: string;
  texto: string;
  correcao: CorrecaoRedacao | null;
  criado_em: string;
}

/** Histórico do aluno para a tela: as 20 mais recentes, filtradas no banco. */
export async function listarRedacoes(alunoId: string): Promise<RedacaoRegistro[]> {
  if (demoSemBanco()) return [];
  try {
    const { data, error } = await supabaseServer()
      .from("redacoes")
      .select("id, tema, texto, correcao, criado_em")
      .eq("aluno_id", alunoId)
      .order("criado_em", { ascending: false })
      .limit(20);
    if (error) {
      console.warn(`[redacao] histórico indisponível: ${error.message}`);
      return [];
    }
    return (data ?? []) as RedacaoRegistro[];
  } catch (e) {
    console.warn(`[redacao] Supabase indisponível ao listar: ${(e as Error)?.message ?? e}`);
    return [];
  }
}
