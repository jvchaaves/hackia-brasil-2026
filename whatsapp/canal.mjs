import whatsapp from "whatsapp-web.js";
import qr from "qrcode-terminal";

/** @typedef {{ enviar(telefone: string, texto: string): Promise<void>, aoReceber(receber: (telefone: string, texto: string) => Promise<void>): void }} CanalMensagem */

export function criarCanalWhatsApp({ teste, perfilTeste } = {}) {
  const { Client, LocalAuth } = whatsapp;
  const executablePath = process.env.WHATSAPP_CHROME_PATH;
  const cliente = new Client({
    authStrategy: new LocalAuth(perfilTeste ? { dataPath: perfilTeste } : undefined),
    puppeteer: { headless: true, ...(executablePath ? { executablePath } : {}) },
    ...(teste ? { webVersionCache: { type: "none" } } : {}),
  });
  cliente.on("qr", codigo => qr.generate(codigo, { small: true }));

  /** @type {CanalMensagem} */
  const canal = {
    async enviar(telefone, texto) {
      if (teste && (!teste.enviar || telefone !== teste.telefone)) {
        throw new Error("Envio recusado pelo modo de teste.");
      }
      const id = await cliente.getNumberId(telefone.slice(1));
      if (!id?._serialized) throw new Error("Contato do WhatsApp indisponível.");
      await cliente.sendMessage(id._serialized, texto, teste ? { sendSeen: false } : undefined);
    },
    aoReceber(receber) {
      let fila = Promise.resolve();
      cliente.on("message", mensagem => {
        if (mensagem.fromMe || mensagem.type !== "chat" || !mensagem.body?.trim()) return;
        if (!/@(?:c\.us|lid)$/.test(mensagem.from)) return;
        if (teste && !mensagem.body.startsWith(teste.inicio)) return;
        fila = fila.then(async () => {
          const conta = mensagem.from.endsWith("@lid")
            ? (await cliente.getContactLidAndPhone([mensagem.from]))[0]?.pn
            : mensagem.from;
          if (!conta || !/^\d+@c\.us$/.test(conta)) return;
          await receber(`+${conta.split("@")[0]}`, mensagem.body.trim().slice(0, 1500));
        }).catch(() => console.error("[whatsapp] falha na conversa de entrada"));
      });
    },
  };
  return { cliente, canal };
}
