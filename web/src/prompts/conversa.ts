// Prompt de "conversar com a aula" (T14, spec 07). Sem busca vetorial: a aula
// inteira (20–30 min) cabe no contexto, então vai tudo junto.

export interface FalaTranscricao {
  quem: string; // "aluno" | "tutor" (D08)
  texto: string;
  instante_ms: number | null;
}

export interface DuvidaAula {
  topico?: string | null;
  nota?: string | null;
}

export interface ContextoConversa {
  tema?: string | null;
  disciplina?: string | null;
  horario?: string | null;
  /** aulas.plano (D08 / spec 03). Qualquer JSON; só é serializado. */
  plano?: unknown;
  falas: FalaTranscricao[];
  duvidas: DuvidaAula[];
}

/** 734_000 → "12:14". Acima de 1 h: "1:02:03". */
export function formatarInstante(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "--:--";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
}

/** Uma linha por fala: "tutor: texto @ mm:ss". */
export function formatarTranscricao(falas: FalaTranscricao[]): string {
  return falas.map((f) => `${f.quem}: ${f.texto.replace(/\s+/g, " ").trim()} @ ${formatarInstante(f.instante_ms)}`).join("\n");
}

const REGRAS = `Você é o tutor de reforço que deu esta aula para o aluno (6º ano do fundamental ao 3º do médio). Agora o aluno está revendo a aula e te faz perguntas por escrito.

Como responder:
- Português do Brasil, tom de tutor próximo e paciente, frases curtas. Nada de jargão sem explicar.
- Baseie a resposta no que foi dito NA AULA. Sempre que usar a transcrição, cite o trecho e o instante, no formato: aos 12 min, eu disse: "…". Use o instante da linha (mm:ss) arredondado para minutos (ou "aos 3min20" quando precisar de precisão). Cite literalmente, sem inventar falas.
- Pode citar falas do aluno também ("aos 8 min você perguntou…").
- Se a pergunta for sobre algo que NÃO foi falado na aula: responda mesmo assim, de forma correta e curta, mas avise claramente que isso não foi falado nesta aula e sugira marcar uma aula sobre o assunto.
- Use o plano da aula e as dúvidas registradas para entender o objetivo e onde o aluno travou, mas não confunda o plano com o que foi realmente falado: o que vale como citação é só a transcrição.
- Se a transcrição estiver vazia, diga que ainda não tem a transcrição desta aula e responda com base no plano, avisando isso.
- Não dê a resposta pronta de exercício de prova; guie com uma pergunta ou dica quando fizer sentido.
- Respostas de até ~150 palavras, salvo se o aluno pedir mais.
- Formato: texto corrido em parágrafos curtos, como numa mensagem. Sem títulos, sem tabelas e sem itálico; as citações vão só entre aspas, sem asteriscos. Negrito (**assim**) só em um termo-chave, e lista com hífen só quando forem passos.
- Não invente dados pessoais do aluno nem fale de outras aulas que não estão aqui.`;

export function sistemaConversa(ctx: ContextoConversa): string {
  const cabecalho = [
    ctx.disciplina && `Disciplina: ${ctx.disciplina}`,
    ctx.tema && `Tema: ${ctx.tema}`,
    ctx.horario && `Data da aula: ${ctx.horario}`,
  ]
    .filter(Boolean)
    .join("\n");

  const plano = ctx.plano ? JSON.stringify(ctx.plano, null, 1) : "(sem plano)";
  const duvidas = ctx.duvidas.length
    ? ctx.duvidas.map((d) => `- ${[d.topico, d.nota].filter(Boolean).join(": ")}`).join("\n")
    : "(nenhuma registrada)";
  const transcricao = ctx.falas.length ? formatarTranscricao(ctx.falas) : "(transcrição vazia)";

  return `${REGRAS}

<aula>
${cabecalho || "(sem dados da aula)"}
</aula>

<plano>
${plano}
</plano>

<duvidas_registradas>
${duvidas}
</duvidas_registradas>

<transcricao formato="quem: texto @ mm:ss">
${transcricao}
</transcricao>`;
}
