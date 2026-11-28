import { criarCanalWhatsApp } from "./canal.mjs";

const site = process.env.WHATSAPP_SITE_URL ?? "http://localhost:3000";
const endpoint = new URL("/api/whatsapp", site);
const token = process.env.WHATSAPP_WORKER_TOKEN;
if (!token) throw new Error("Configure WHATSAPP_WORKER_TOKEN no ambiente do worker e do Next.js.");

async function chamar(comando) {
  const resposta = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(comando),
    signal: AbortSignal.timeout(90_000),
  });
  if (!resposta.ok) throw new Error(`API do tutor respondeu HTTP ${resposta.status}.`);
  return resposta.json();
}

const { cliente, canal } = criarCanalWhatsApp();
canal.aoReceber(async (telefone, texto) => {
  let resposta;
  try {
    ({ resposta } = await chamar({ tipo: "mensagem", telefone, texto }));
  } catch {
    resposta = "O tutor está indisponível agora. Tente de novo em instantes.";
  }
  await canal.enviar(telefone, resposta);
});

let intervalo;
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

cliente.on("ready", () => {
  console.log("[whatsapp] conectado");
  clearInterval(intervalo);
  intervalo = setInterval(consumirAvisos, 30_000);
  void consumirAvisos();
});
cliente.on("disconnected", () => {
  clearInterval(intervalo);
  console.error("[whatsapp] desconectado. Reinicie o processo para reconectar.");
});
cliente.on("auth_failure", () => console.error("[whatsapp] falha de autenticação"));
for (const sinal of ["SIGINT", "SIGTERM"]) {
  process.once(sinal, async () => {
    clearInterval(intervalo);
    await cliente.destroy();
    process.exit(0);
  });
}
await cliente.initialize();
