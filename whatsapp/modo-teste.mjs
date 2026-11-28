const LIMITE_RESPOSTAS = 10;

export function configurarTeste(ambiente, endpoint) {
  const {
    WHATSAPP_MODO_TESTE: modo,
    WHATSAPP_TESTE_TELEFONE: telefone,
    WHATSAPP_TESTE_PREFIXO: prefixo,
    WHATSAPP_TESTE_ENVIAR: enviar,
  } = ambiente;
  if (modo !== "1") {
    if ((modo && modo !== "0") || telefone || prefixo || enviar) {
      throw new Error("Para usar as flags de teste, configure WHATSAPP_MODO_TESTE=1.");
    }
    return null;
  }
  if (!/^\+[1-9][0-9]{7,14}$/.test(telefone ?? "")) {
    throw new Error("Configure WHATSAPP_TESTE_TELEFONE com um único número autorizado em formato E.164.");
  }
  if (!/^TUTOR-[A-Z0-9]{8,24}$/.test(prefixo ?? "")) {
    throw new Error("Configure WHATSAPP_TESTE_PREFIXO com TUTOR- seguido de 8 a 24 letras maiúsculas ou números.");
  }
  if (enviar && enviar !== "0" && enviar !== "1") {
    throw new Error("WHATSAPP_TESTE_ENVIAR aceita 0 ou 1.");
  }
  if (endpoint.protocol !== "http:" || endpoint.hostname !== "127.0.0.1" || endpoint.username || endpoint.password) {
    throw new Error("O teste exige WHATSAPP_SITE_URL em http://127.0.0.1.");
  }
  return { telefone, inicio: prefixo + " ", enviar: enviar === "1" };
}

export function receberNoTeste(teste, { responder, enviar, registrar }) {
  let tentativas = 0;
  return async (telefone, texto) => {
    if (telefone !== teste.telefone || !texto.startsWith(teste.inicio)) return;
    const mensagem = texto.slice(teste.inicio.length).trim();
    if (!mensagem || tentativas >= LIMITE_RESPOSTAS) return;
    if (!teste.enviar) {
      registrar("[whatsapp] mensagem de teste recebida. Respostas desativadas.");
      return;
    }
    tentativas += 1;
    const { resposta } = await responder(telefone, mensagem);
    if (typeof resposta === "string" && resposta.trim()) await enviar(telefone, resposta);
  };
}
