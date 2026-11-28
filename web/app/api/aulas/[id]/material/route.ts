// V17 · O aluno manda a prova ou a lista (PDF ou foto) e o tutor de voz recebe as questões.
//
// POST /api/aulas/<id>/material   multipart/form-data, campo `arquivo` (PDF, PNG, JPEG ou WEBP, até 10 MB)
// → 200 {ok: true, id, titulo, questoes, entregue}
//   erro {erro, mensagem} com 400 · 401 · 403 · 404 · 413 · 415 · 502 · 503
//
// 1. Sessão e dono da aula: mesmo helper das outras rotas de /api/aulas (../../sessao.ts).
// 2. Tipo pelo conteúdo do arquivo e tamanho (src/material/regras.ts).
// 3. Extração pelo adaptador de IA (Claude → OpenAI). Só Ollama disponível → 503.
// 4. Evento `aula.material_enviado` em `eventos` (se houver banco). O arquivo não é guardado.
// 5. Pacotes ≤ 12 KB no tópico `material` da sala `aula_<id>` (sendData, entrega confiável).
//    LiveKit sem chaves ou sala fechada (aula não começou): {entregue: false}, não é erro.
import { NextResponse, type NextRequest } from "next/server";
import { buscarAula } from "@/src/components/aula/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { estourou } from "@/src/lib/ratelimit";
import { supabaseServer } from "@/src/lib/supabase";
import { entregarNaSala } from "@/src/material/entrega";
import { extrairQuestoes, leAnexos } from "@/src/material/extrair";
import { LIMITE_BYTES, dividirEmPacotes, validarArquivo } from "@/src/material/regras";
import { nomeDaSala } from "@/src/sala/regras";
import { alunoDaRequisicao } from "../../sessao";

export const maxDuration = 180;

/** Mesma sala do modo demo em /aulas/<id>/sala (todas as aulas fictícias caem em `aula_demo`). */
const SALA_DEMO = "demo";
/** Folga para os cabeçalhos do multipart antes de recusar pelo Content-Length. */
const FOLGA_MULTIPART = 64 * 1024;

const semCache = { "Cache-Control": "no-store" };
const erro = (status: number, codigo: string, mensagem: string) =>
  NextResponse.json({ erro: codigo, mensagem }, { status, headers: semCache });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: aulaId } = await params;

  const alunoId = await alunoDaRequisicao();
  if (!alunoId) return erro(401, "nao_autenticado", "Entre com seu aluno para enviar a prova.");

  // T40 (QA F3): 10 leituras por dia por aluno (cada uma é uma chamada de visão na IA).
  if (estourou("material", alunoId, req.headers) !== null) {
    return NextResponse.json(
      { ok: false, erro: "limite", mensagem: "Você já mandou muitas provas hoje. Tente de novo amanhã." },
      { status: 429, headers: semCache },
    );
  }

  const tamanhoDeclarado = Number(req.headers.get("content-length") ?? 0);
  if (tamanhoDeclarado > LIMITE_BYTES + FOLGA_MULTIPART) {
    return erro(413, "arquivo_grande", "O arquivo passa de 10 MB. Mande uma foto menor ou só as páginas das questões.");
  }

  let arquivo: File;
  try {
    const campo = (await req.formData()).get("arquivo");
    if (!(campo instanceof File)) return erro(400, "sem_arquivo", "Envie o arquivo no campo `arquivo` (multipart/form-data).");
    arquivo = campo;
  } catch {
    return erro(400, "corpo_invalido", "Envie o arquivo como multipart/form-data, no campo `arquivo`.");
  }

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const valido = validarArquivo({ tamanho: bytes.byteLength, inicio: bytes.subarray(0, 16) });
  if (!valido.ok) return erro(valido.status, valido.erro, valido.mensagem);

  if (!leAnexos()) {
    return erro(503, "ia_sem_leitura", "A leitura de provas precisa do Claude ou da OpenAI, e nenhum dos dois está configurado (o modelo local não lê arquivo).");
  }

  const aulaRes = await buscarAula(aulaId);
  if (!aulaRes.ok) {
    console.warn(`[material] aula ${aulaId}: ${aulaRes.erro}`);
    return erro(503, "banco", "Não foi possível falar com o banco.");
  }
  if (!aulaRes.dados) return erro(404, "sem_aula", "Não achei essa aula.");
  if (aulaRes.dados.aluno_id !== alunoId) return erro(403, "outro_aluno", "Essa aula é de outro aluno.");

  const lido = await extrairQuestoes({ tipo: valido.tipo, bytes, nome: arquivo.name || undefined });
  if (!lido.ok) {
    console.warn(`[material] aula ${aulaId}: extração ${lido.motivo}: ${lido.detalhe.slice(0, 300)}`);
    return lido.motivo === "sem_questoes"
      ? erro(400, "sem_questoes", "Não consegui achar questões nesse arquivo. Tente uma foto mais nítida, reta e com boa luz.")
      : erro(502, "ia_falhou", "Não consegui ler a prova agora. Tente de novo em alguns segundos.");
  }
  const { titulo, disciplina, questoes } = lido.material;
  const id = crypto.randomUUID();

  // Persistência: só o texto extraído, nunca o arquivo. Falha aqui não derruba a entrega.
  if (!demoSemBanco()) {
    try {
      const { error } = await supabaseServer()
        .from("eventos")
        .insert({ tipo: "aula.material_enviado", aula_id: aulaId, dados: { id, titulo, ...(disciplina ? { disciplina } : {}), questoes } });
      if (error) console.warn(`[material] insert em eventos falhou: ${error.message}`);
    } catch (e) {
      console.warn(`[material] eventos indisponível: ${(e as Error)?.message ?? e}`);
    }
  }

  const salas = demoSemBanco() ? [nomeDaSala(aulaId), nomeDaSala(SALA_DEMO)] : [nomeDaSala(aulaId)];
  const entrega = await entregarNaSala(salas, dividirEmPacotes(lido.material, id));
  console.info(
    `[material] aula ${aulaId}: ${questoes.length} questões por ${lido.provedor}; ` +
      (entrega.entregue ? `entregue em ${entrega.sala}` : `não entregue ao tutor (${entrega.motivo})`),
  );

  return NextResponse.json(
    { ok: true, id, titulo, ...(disciplina ? { disciplina } : {}), questoes, entregue: entrega.entregue },
    { headers: semCache },
  );
}
