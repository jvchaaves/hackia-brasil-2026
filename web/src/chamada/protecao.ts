import { createHash, timingSafeEqual } from "node:crypto";
import { verificarPagina } from "./assinatura";

// Regras puras de acesso (issues #1 e #2 do pentest). Falham fechadas.

const resumo = (valor: string) => createHash("sha256").update(valor).digest();

export type Decisao = { ok: true; aviso?: string } | { ok: false; status: 401 | 403 | 404 | 503; erro: string };

/**
 * /api/chamada/{entrar,sair,status}. Com CHAMADA_CHAVE: exige `x-chamada-chave` igual.
 * Sem a chave: 503, salvo desenvolvimento local com a presença simulada. Nunca aberto com o Recall real.
 */
export function acessoChamada(entrada: {
  chave: string | undefined;
  recebida: string | null;
  producao: boolean;
  presenca: "recall" | "simulada";
}): Decisao {
  const { chave, recebida, producao, presenca } = entrada;
  if (chave) {
    return timingSafeEqual(resumo(recebida ?? ""), resumo(chave)) ? { ok: true } : { ok: false, status: 401, erro: "nao_autorizado" };
  }
  if (!producao && presenca === "simulada") {
    return { ok: true, aviso: "CHAMADA_CHAVE ausente: rotas abertas só porque é desenvolvimento com a presença simulada" };
  }
  return { ok: false, status: 503, erro: "chamada_nao_configurada" };
}

/** Só reunião do Google Meet: https, host exato meet.google.com, sem porta nem credenciais, com caminho. */
export function meetingUrlValida(bruta: string): boolean {
  let url: URL;
  try {
    url = new URL(bruta);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.hostname === "meet.google.com" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    url.pathname.length > 1
  );
}

/** Mesmo formato do token do LiveKit (D16): cabe na URL das páginas e no nome da sala. */
export const aulaIdSeguro = (aulaId: string) => /^[A-Za-z0-9_-]{1,64}$/.test(aulaId);

/** Páginas locais de teste (`/teste-sala`, `/tutor/teste`, `/quadro/teste`): abertas só fora de produção. */
export const ehPaginaDeTeste = (aulaId: string, producao: boolean) => !producao && aulaId === "teste";

/**
 * Token do LiveKit para `mascote` e `quadro` (páginas abertas pelo bot, sem cookie): exige `t` assinado.
 * Sem CHAMADA_CHAVE: 503 em produção; fora dela segue aberto, com aviso.
 */
export function acessoPagina(entrada: {
  chave: string | undefined;
  t: string | undefined;
  aulaId: string;
  papel: "mascote" | "quadro";
  producao: boolean;
  agoraMs?: number;
}): Decisao {
  const { chave, t, aulaId, papel, producao, agoraMs } = entrada;
  if (!chave) {
    if (producao) return { ok: false, status: 503, erro: "pagina_nao_configurada" };
    return { ok: true, aviso: `CHAMADA_CHAVE ausente: token de ${papel} sem assinatura (só fora de produção)` };
  }
  if (!t) return { ok: false, status: 401, erro: "assinatura_ausente" };
  const r = verificarPagina({ chave, t, aulaId, papel, agoraMs });
  if (r.ok) return { ok: true };
  return { ok: false, status: 403, erro: r.motivo === "expirado" ? "assinatura_expirada" : "assinatura_invalida" };
}
