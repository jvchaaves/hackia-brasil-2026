import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { alunoDaRequisicao } from "@/app/api/aulas/sessao";
import { ehPaginaDeTeste, acessoPagina, type Decisao } from "@/src/chamada/protecao";
import { buscarAula } from "@/src/components/aula/dados";
import { demoSemBanco } from "@/src/lib/demo";
import {
  configLiveKit,
  identidadeDe,
  nomeDaSala,
  nomeDe,
  permissoesDe,
  validadeSegundos,
  validarPedidoToken,
  type PedidoToken,
} from "@/src/sala/regras";

// D08: POST /api/livekit/token {aula_id, papel, t?} → {token, url}. Roda no Node (padrão com cacheComponents;
// o `runtime` não pode ser exportado aqui).
// Acesso (issue #1): `aluno` exige a sessão e ser o dono da aula; `mascote` e `quadro` (abertas pelo bot,
// sem cookie) exigem a assinatura `t` que o orquestrador põe na URL da página.
const semCache = { "Cache-Control": "no-store" };

const MENSAGENS: Record<string, string> = {
  sem_sessao: "Entre com seu aluno para acessar a sala.",
  outro_aluno: "Essa sala é de outro aluno.",
  aula_nao_encontrada: "Aula não encontrada.",
  banco: "Não foi possível conferir a aula agora. Tente de novo.",
  pagina_nao_configurada: "A página do tutor não está configurada no servidor (falta CHAMADA_CHAVE).",
  assinatura_ausente: "Esta página precisa do link assinado que o tutor recebe.",
  assinatura_invalida: "O link desta página não vale para esta aula.",
  assinatura_expirada: "O link desta página expirou.",
};

async function acessoAluno(aulaId: string): Promise<Decisao> {
  const aluno = await alunoDaRequisicao();
  if (!aluno) return { ok: false, status: 401, erro: "sem_sessao" };
  const r = await buscarAula(aulaId);
  if (!r.ok) {
    console.error(`[livekit/token] não consegui ler a aula ${aulaId}: ${r.erro}`);
    return { ok: false, status: 503, erro: "banco" };
  }
  if (r.dados) return r.dados.aluno_id === aluno ? { ok: true } : { ok: false, status: 403, erro: "outro_aluno" };
  // Modo demo sem banco: mesma regra da tela da sala, que entra mesmo sem a aula no dataset (sala `aula_demo`).
  return demoSemBanco() ? { ok: true } : { ok: false, status: 404, erro: "aula_nao_encontrada" };
}

async function decidir({ aula_id, papel, t }: PedidoToken): Promise<Decisao> {
  const producao = process.env.NODE_ENV === "production";
  if (ehPaginaDeTeste(aula_id, producao)) {
    return { ok: true, aviso: `aula "teste" aberta para ${papel} (só fora de produção)` };
  }
  if (papel === "aluno") return acessoAluno(aula_id);
  return acessoPagina({ chave: process.env.CHAMADA_CHAVE, t, aulaId: aula_id, papel, producao });
}

export async function POST(request: Request) {
  const config = configLiveKit(process.env);
  if (!config.ok) {
    return NextResponse.json(
      {
        erro: "livekit_nao_configurado",
        mensagem: `A sala de voz não está configurada no servidor. Faltam: ${config.faltando.join(", ")}.`,
      },
      { status: 503, headers: semCache },
    );
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json(
      { erro: "corpo_invalido", mensagem: "Envie um JSON com aula_id e papel." },
      { status: 400, headers: semCache },
    );
  }

  const validado = validarPedidoToken(corpo);
  if (!validado.ok) {
    return NextResponse.json({ erro: validado.erro, mensagem: validado.mensagem }, { status: 400, headers: semCache });
  }
  const { aula_id, papel } = validado.pedido;

  const acesso = await decidir(validado.pedido);
  if (!acesso.ok) {
    console.warn(`[livekit/token] ${papel} na aula ${aula_id} recusado: ${acesso.erro}`);
    return NextResponse.json(
      { erro: acesso.erro, mensagem: MENSAGENS[acesso.erro] ?? "Acesso à sala recusado." },
      { status: acesso.status, headers: semCache },
    );
  }
  if (acesso.aviso) console.warn(`[livekit/token] ${acesso.aviso}`);

  try {
    const at = new AccessToken(config.apiKey, config.apiSecret, {
      identity: identidadeDe(papel, aula_id),
      name: nomeDe(papel),
      ttl: validadeSegundos(papel),
      attributes: { papel },
    });
    at.addGrant({ roomJoin: true, room: nomeDaSala(aula_id), ...permissoesDe(papel) });
    const token = await at.toJwt();
    return NextResponse.json({ token, url: config.url }, { headers: semCache });
  } catch {
    console.error("[livekit/token] falha ao assinar o token");
    return NextResponse.json(
      { erro: "token_falhou", mensagem: "Não foi possível gerar o acesso à sala." },
      { status: 500, headers: semCache },
    );
  }
}
