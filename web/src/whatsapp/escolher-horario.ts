const semana = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const dia = `(?:hoje|(?:depois de )?amanha|(?:${semana.join("|")})(?:-feira)?|(?:dia )?\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{4}-\\d{2}-\\d{2})`;
const mencaoDeDia = new RegExp(`\\b${dia}\\b`);
const horarioInformado = new RegExp(
  `^(?:(?<antes>${dia}) )?(?<preposicao>as |das )?(?<hora>\\d{1,2})`
  + `(?:(?::|h)(?<minutos>\\d{2})|(?<unidade>h| horas?))?(?: (?:de )?(?<depois>${dia}))?$`,
);

export function normalizar(texto: string) {
  // Preserva datas, horas e sinais numéricos, inclusive entradas incompletas.
  return texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .replace(/(\d+(?:[:/.,-]\d+)+(?:[:/-])?|\d+[:/-]|[+−\p{Dash_Punctuation}]\s*\d+|[a-z]+-feira\b)|\p{P}/gu,
      (_, trecho) => trecho ?? " ")
    .replace(/\s+/g, " ").trim();
}

export function escolha(texto: string): number {
  const numero = /^(?:(?:opcao|horario|aula) )?([1-9][0-9]*)$/.exec(normalizar(texto));
  return numero ? Number(numero[1]) - 1 : -1;
}

export function mencionouDia(texto: string) {
  return mencaoDeDia.test(normalizar(texto));
}

function correspondeAoDia(pedido: string, data: string, hoje: string) {
  const relativo = ["hoje", "amanha", "depois de amanha"].indexOf(pedido);
  if (relativo >= 0) {
    const civil = new Date(`${hoje}T00:00:00Z`);
    civil.setUTCDate(civil.getUTCDate() + relativo);
    return data === civil.toISOString().slice(0, 10);
  }
  const diaDaSemana = semana.indexOf(pedido.replace(/-feira$/, ""));
  if (diaDaSemana >= 0) return new Date(`${data}T00:00:00Z`).getUTCDay() === diaDaSemana;
  if (!pedido.includes("/")) return data === pedido;
  const [d, m, a] = pedido.replace(/^dia /, "").split("/");
  const [ano, mes, dia] = data.split("-");
  return Number(d) === Number(dia) && Number(m) === Number(mes)
    && (!a || a === ano || a === ano.slice(2));
}

export function escolherHorario(mensagem: string, oferecidos: string[], fuso: string, agora: Date) {
  const indice = escolha(mensagem);
  if (indice >= 0) return oferecidos[indice];

  // Frases sobre outros compromissos ou com várias opções não confirmam a reserva.
  const texto = normalizar(mensagem)
    .replace(/^(?:sim )?(?:pode ser|prefiro|confirmo|quero|fico com|escolho|vou de) /, "")
    .replace(/^(?:o|a) (?:horario )?/, "")
    .replace(/ (?:funciona(?: (?:para|pra) mim)?|esta bom|pode ser)$/, "");
  const pedido = horarioInformado.exec(texto)?.groups;
  if (!pedido || !(pedido.preposicao || pedido.minutos || pedido.unidade) || (pedido.antes && pedido.depois)) {
    return undefined;
  }
  if (Number(pedido.hora) > 23 || Number(pedido.minutos ?? 0) > 59) return undefined;

  const referencia = pedido.antes ?? pedido.depois;
  const relogio = new Intl.DateTimeFormat("sv-SE", {
    timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const calendario = new Intl.DateTimeFormat("sv-SE", {
    timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit",
  });
  const hora = pedido.hora.padStart(2, "0") + ":" + (pedido.minutos ?? "00");
  const opcoes = oferecidos.filter(iso => {
    const instante = new Date(iso);
    if (!Number.isFinite(instante.getTime()) || relogio.format(instante) !== hora) return false;
    return !referencia || correspondeAoDia(referencia, calendario.format(instante), calendario.format(agora));
  });
  return opcoes.length === 1 ? opcoes[0] : undefined;
}
