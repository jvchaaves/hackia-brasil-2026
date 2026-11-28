import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/src/lib/supabase";

const cookieResponsavel = "tutor_responsavel";
const duracaoSessao = 7 * 24 * 60 * 60;
const tokenValido = /^[A-Za-z0-9_-]{43}$/;

const novoToken = () => randomBytes(32).toString("base64url");
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export function urlPortalResponsavel() {
  const base = process.env.WHATSAPP_SITE_URL;
  if (!base) return null;
  try {
    const url = new URL("/responsavel", base);
    return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost") ? url : null;
  } catch {
    return null;
  }
}

export async function criarLinkResponsavel(responsavelId: string) {
  const url = urlPortalResponsavel();
  if (!url) return null;
  const token = novoToken();
  const db = supabaseServer();
  const expirados = await db.from("responsavel_acessos").delete()
    .eq("responsavel_id", responsavelId).lt("expira_em", new Date().toISOString());
  if (expirados.error) throw expirados.error;
  const { error } = await db.from("responsavel_acessos").insert({
    token_hash: hash(token), responsavel_id: responsavelId,
    expira_em: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  if (error) throw error;
  url.pathname += "/entrar";
  url.searchParams.set("token", token);
  return url.toString();
}

export async function trocarConvitePorSessao(convite: string) {
  if (!tokenValido.test(convite)) return false;
  const token = novoToken();
  const { data, error } = await supabaseServer().rpc("abrir_sessao_responsavel", {
    p_convite: hash(convite), p_sessao: hash(token),
  });
  if (error) throw error;
  if (!data) return false;
  const store = await cookies();
  store.set(cookieResponsavel, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/responsavel", maxAge: duracaoSessao,
  });
  return true;
}

export async function sessaoResponsavel(): Promise<string | null> {
  const token = (await cookies()).get(cookieResponsavel)?.value;
  if (!token || !tokenValido.test(token)) return null;
  const { data, error } = await supabaseServer().from("responsavel_acessos").select("responsavel_id")
    .eq("token_hash", hash(token)).eq("sessao", true)
    .gt("expira_em", new Date().toISOString()).maybeSingle<{ responsavel_id: string }>();
  if (error) throw error;
  return data?.responsavel_id ?? null;
}

export async function exigirResponsavel() {
  const responsavel = await sessaoResponsavel();
  if (!responsavel) redirect("/responsavel");
  return responsavel;
}

export async function encerrarSessaoResponsavel() {
  const store = await cookies();
  const token = store.get(cookieResponsavel)?.value;
  if (token && tokenValido.test(token)) {
    const { error } = await supabaseServer().from("responsavel_acessos").delete()
      .eq("token_hash", hash(token)).eq("sessao", true);
    if (error) throw error;
  }
  store.set(cookieResponsavel, "", { path: "/responsavel", maxAge: 0 });
}
