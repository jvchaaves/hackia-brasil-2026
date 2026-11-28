import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarCanalWhatsApp } from "./canal.mjs";
import { configurarTeste, receberNoTeste } from "./modo-teste.mjs";

const site = process.env.WHATSAPP_SITE_URL ?? "http://localhost:3000";
const endpoint = new URL("/api/whatsapp", site);
const teste = configurarTeste(process.env, endpoint);
const token = process.env.WHATSAPP_WORKER_TOKEN;
if ((!teste || teste.enviar) && !token) {
  throw new Error("Configure WHATSAPP_WORKER_TOKEN no ambiente do worker e do Next.js.");
}
if (teste && !process.stdout.isTTY) throw new Error("Abra o modo de teste em um terminal privado para exibir o QR.");

async function chamar(comando) {
  const resposta = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(comando),
    signal: AbortSignal.timeout(90_000),
    ...(teste ? { redirect: "error" } : {}),
  });
  if (!resposta.ok) throw new Error(`API do tutor respondeu HTTP ${resposta.status}.`);
  return resposta.json();
}

const perfilTeste = teste ? mkdtempSync(join(tmpdir(), "hackia-whatsapp-teste-")) : undefined;
const { cliente, canal } = criarCanalWhatsApp({ teste, perfilTeste });
const responder = (telefone, texto) => chamar({ tipo: "mensagem", telefone, texto });
if (teste) {
  canal.aoReceber(receberNoTeste(teste, { responder, enviar: canal.enviar, registrar: console.log }));
} else {
  canal.aoReceber(async (telefone, texto) => {
    let resposta;
    try {
      ({ resposta } = await responder(telefone, texto));
    } catch {
      resposta = "O tutor está indisponível agora. Tente de novo em instantes.";
    }
    await canal.enviar(telefone, resposta);
  });
}

let intervalo;
let prazoTeste;
let emExecucao = false;
async function consumirAvisos() {
  if (emExecucao) return;
  emExecucao = true;
  try {
    const { envios } = await chamar({ tipo: "buscar" });
    for (const { chave, telefone, corpo } of envios) {
      try {
        await canal.enviar(telefone, corpo);
        await chamar({ tipo: "enviado", chave });
      } catch {
        console.error("[whatsapp] aviso pendente de nova tentativa");
      }
    }
  } catch {
    console.error("[whatsapp] fila de avisos indisponível");
  } finally {
    emExecucao = false;
  }
}

if (teste) {
  cliente.on("ready", () => console.log("[whatsapp] teste conectado. Fila de avisos desligada."));
} else {
  cliente.on("ready", () => {
    console.log("[whatsapp] conectado");
    clearInterval(intervalo);
    intervalo = setInterval(consumirAvisos, 30_000);
    void consumirAvisos();
  });
}
cliente.on("disconnected", () => {
  clearInterval(intervalo);
  console.error("[whatsapp] desconectado. Reinicie o processo para reconectar.");
  if (teste) void encerrar(1);
});
cliente.on("auth_failure", () => {
  console.error("[whatsapp] falha de autenticação");
  if (teste) void encerrar(1);
});
let encerrando = false;
async function encerrar(codigo) {
  if (encerrando) return;
  encerrando = true;
  clearInterval(intervalo);
  clearTimeout(prazoTeste);
  try {
    await cliente.destroy();
  } catch {
    console.error("[whatsapp] falha ao fechar o navegador");
    codigo = 1;
  }
  try {
    if (perfilTeste) rmSync(perfilTeste, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    console.error("[whatsapp] falha ao limpar o perfil de teste. Remova o aparelho vinculado no celular.");
    codigo = 1;
  }
  process.exit(codigo);
}
for (const sinal of ["SIGINT", "SIGTERM"]) {
  process.once(sinal, () => void encerrar(0));
}
if (teste) {
  prazoTeste = setTimeout(() => {
    console.log("[whatsapp] prazo de dez minutos encerrado. Remova o aparelho vinculado no celular.");
    void encerrar(0);
  }, 10 * 60_000);
}
try {
  await cliente.initialize();
} catch (erro) {
  if (!teste) throw erro;
  console.error("[whatsapp] não foi possível iniciar a sessão de teste");
  await encerrar(1);
}
