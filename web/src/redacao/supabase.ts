// Acesso ao Supabase da tela/rota de redação. Tudo defensivo: tabela ou env
// ausente vira log + continua, nunca derruba a correção.

import { alunoIdAtual } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import type { CorrecaoRedacao } from "./tipos";

/**
 * Resolve o aluno logado na demo:
 *   1. parâmetro explícito (query `?aluno=` ou `aluno_id` no body)
 *   2. cookie `aluno_id` (sessão simples do site base — `alunoIdAtual`, T15)
 *   3. primeiro aluno cadastrado no Supabase
 */
export async function resolverAlunoId(
  explicito?: string | null,
): Promise<string | null> {
  if (explicito) return explicito;
  try {
    const doCookie = await alunoIdAtual();
    if (doCookie) return doCookie;
  } catch {
    // fora de contexto de request: segue para o fallback do banco
  }
  try {
    const { data, error } = await supabaseServer()
      .from("alunos")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (error) {
      console.warn(`[redacao] fallback do aluno falhou: ${error.message}`);
      return null;
    }
    return (data?.id as string | undefined) ?? null;
  } catch (e) {
    console.warn(`[redacao] Supabase indisponível ao resolver aluno: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

/**
 * Insere em `redacoes` (aluno, tema, texto, correção JSON — spec 01).
 * O nome da coluna do aluno varia (`aluno_id`/`aluno`): tenta os dois.
 * Devolve o id inserido ou null se não persistiu (log no servidor).
 */
export async function salvarRedacao(reg: {
  alunoId: string | null;
  tema: string;
  texto: string;
  correcao: CorrecaoRedacao;
}): Promise<string | null> {
  const base: Record<string, unknown> = {
    tema: reg.tema,
    texto: reg.texto,
    correcao: reg.correcao,
  };
  const tentativas: Record<string, unknown>[] = reg.alunoId
    ? [
        { ...base, aluno_id: reg.alunoId },
        { ...base, aluno: reg.alunoId },
        base,
      ]
    : [base];

  for (const corpo of tentativas) {
    try {
      const { data, error } = await supabaseServer()
        .from("redacoes")
        .insert(corpo)
        .select("id")
        .maybeSingle();
      if (!error) return (data?.id as string | undefined) ?? null;
      console.warn(`[redacao] insert em redacoes falhou: ${error.message}`);
    } catch (e) {
      console.warn(`[redacao] Supabase indisponível ao salvar: ${(e as Error)?.message ?? e}`);
      return null;
    }
  }
  return null;
}

export interface RedacaoRegistro {
  id?: string;
  tema?: string;
  texto?: string;
  correcao?: CorrecaoRedacao;
  criado_em?: string;
  created_at?: string;
  [coluna: string]: unknown;
}

/**
 * Histórico do aluno para a tela. Busca sem filtro/ordenação e resolve no
 * código, tolerando variação de colunas (`aluno_id`/`aluno`, `criado_em`/`created_at`).
 */
export async function listarRedacoes(
  alunoId: string | null,
): Promise<RedacaoRegistro[]> {
  try {
    const { data, error } = await supabaseServer()
      .from("redacoes")
      .select("*")
      .limit(50);
    if (error) {
      console.warn(`[redacao] histórico indisponível: ${error.message}`);
      return [];
    }
    const linhas = (data ?? []) as Record<string, unknown>[];
    const temColunaAluno = linhas.some(
      (l) => l.aluno_id !== undefined || l.aluno !== undefined,
    );
    const filtradas =
      alunoId && temColunaAluno
        ? linhas.filter((l) => l.aluno_id === alunoId || l.aluno === alunoId)
        : linhas;
    const dataDe = (l: Record<string, unknown>) =>
      String(l.criado_em ?? l.created_at ?? "");
    return filtradas
      .sort((a, b) => dataDe(b).localeCompare(dataDe(a)))
      .slice(0, 20) as RedacaoRegistro[];
  } catch (e) {
    console.warn(`[redacao] Supabase indisponível ao listar: ${(e as Error)?.message ?? e}`);
    return [];
  }
}
