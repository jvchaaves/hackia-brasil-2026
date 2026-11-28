// Sessão das rotas /api/aulas/<id>/* (T25, revisão #6). Não é rota: só um helper.
//
// Com banco: vale SÓ o cookie `aluno_id` (sem cookie → a rota responde 401).
// Modo demo sem banco (T21): mesma regra das telas, `exigirAlunoId()` (cookie de
// um aluno demo ou a aluna padrão). Sem isso a tela da aula, que fez auto-login
// sem gravar cookie, teria o chat e os exercícios respondendo 401.
import { demoSemBanco } from "@/src/lib/demo";
import { alunoIdAtual, exigirAlunoId } from "@/src/lib/sessao";

export async function alunoDaRequisicao(): Promise<string | null> {
  return demoSemBanco() ? exigirAlunoId() : alunoIdAtual();
}
