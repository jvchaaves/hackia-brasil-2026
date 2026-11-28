// Prompts do pós-aula (T13, spec 06).

export interface Fala {
  quem: string; // aluno | tutor
  texto: string;
  instante_ms: number;
}

/** Elemento do quadro (D08/D15). `conteudo` é o objeto por tipo de src/quadro/tipos.ts;
 *  plano antigo (antes da T27) ou quadro antigo pode trazer texto livre. */
export interface ElementoQuadro {
  id: string;
  tipo: string;
  conteudo: unknown;
  area?: string;
}

/** Conteúdo ainda em texto livre (formato antigo)? Esses o pós-aula pede para redesenhar. */
export const conteudoAntigo = (e: ElementoQuadro) => typeof e.conteudo !== "object" || e.conteudo === null;

export interface ContextoPosAula {
  tema: string;
  aluno: { nome: string; serie: string };
  plano: {
    objetivos?: string[];
    ponte_com_a_escola?: { texto: string; quando: string; capitulo: string };
    desenhos_previstos?: { bloco_id: string; tipo: string; conteudo: unknown; area: string }[];
    glossario?: { termo: string; definicao: string }[];
  } | null;
  falas: Fala[];
  duvidas: string[];
  elementos: ElementoQuadro[];
}

export const SISTEMA_POS_AULA = `Você transforma a transcrição de uma aula de reforço por voz (tutor digital, 6º ano ao 3º médio) em material de estudo para o aluno.
Regras:
- Use só o que aconteceu na aula (transcrição, plano, quadro, dúvidas). Não invente capítulo ou página: se não souber, escreva "não encontrado".
- Escreva na linguagem do aluno, em português do Brasil, frases curtas.
- Cada fala da transcrição vem como [instante_ms] quem: texto. Ao citar um momento, use o instante_ms exato de uma fala.`;

function cabecalho(c: ContextoPosAula): string {
  const transcricao = c.falas.map((f) => `[${f.instante_ms}] ${f.quem}: ${f.texto}`).join("\n");
  return `AULA: ${c.tema} · aluno ${c.aluno.nome}, série ${c.aluno.serie || "não informada"}

PLANO (objetivos, ponte, glossário):
${c.plano ? JSON.stringify({ objetivos: c.plano.objetivos, ponte_com_a_escola: c.plano.ponte_com_a_escola, glossario: c.plano.glossario }) : "não disponível"}

DÚVIDAS REGISTRADAS NA AULA:
${c.duvidas.length ? c.duvidas.map((d) => `- ${d}`).join("\n") : "(nenhuma)"}

TRANSCRIÇÃO:
${transcricao}`;
}

export function montarPedidoMaterial(c: ContextoPosAula): string {
  return `${cabecalho(c)}

Gere:
- topicos: 3 a 6 tópicos principais, cada um com o instante_ms da fala em que apareceu.
- resumo: uma página (markdown simples em "texto"), ligada ao capítulo do livro em "capitulo" (ou "não encontrado").
- exercicios: exatamente 5 questões, numeradas 1–5, misturando "multipla_escolha" (4 alternativas, gabarito = texto da alternativa certa) e "aberta" (alternativas vazias, gabarito = resposta modelo). Foque nas dúvidas registradas; em "duvida_relacionada" diga qual dúvida a questão cobre (ou "" se nenhuma). Pelo menos uma questão deve cobrir uma dúvida registrada, se houver.
- pontos_de_atencao: o que o aluno ainda não dominou, com motivo (o que ele disse) e sugestão para a próxima aula.`;
}

export function montarPedidoSlides(c: ContextoPosAula): string {
  const desenhos = c.elementos.length
    ? c.elementos
        .map((e) => `- id "${e.id}": ${e.tipo} · ${JSON.stringify(e.conteudo)}${conteudoAntigo(e) ? "  ← FORMATO ANTIGO" : ""}`)
        .join("\n")
    : "(nenhum)";
  return `${cabecalho(c)}

DESENHOS DO QUADRO (conteúdo D15 em JSON):
${desenhos}

Gere de 5 a 8 slides de revisão. Cada slide:
- "titulo": curto.
- "html": HTML simples, só <h2>, <p>, <ul>, <li>, <strong>, <em>. Sem <script>, sem estilos, sem atributos, sem imagens externas.
  Para mostrar um desenho, coloque <div data-desenho="ID"></div> com o id de um desenho (da lista acima ou de "desenhos_novos").
- "desenhos": ids dos desenhos usados no slide (pode ser vazio).
Primeiro slide: tema e objetivos. Último: resumo em 3 frases. Quase todo slide deve ter um desenho.

"desenhos_novos": desenhos para o quadro dos slides, no vocabulário do quadro (no máximo 6, pode ser []).
- Desenho marcado "FORMATO ANTIGO" (texto livre) e usado num slide: redesenhe-o aqui com o MESMO id.
- Slide que precisa de um desenho que não existe: crie aqui com id "s1", "s2"...
Cada item = {id, desenho: {tipo, conteudo, area}}. "conteudo" é um OBJETO com os campos do tipo (todos obrigatórios; use "", [] ou 0 quando não houver):
- titulo: {texto}
- texto: {itens} — 1 a 4 frases curtas.
- formula: {tex, legenda} — tex em TeX/KaTeX, ex.: "2n \\Rightarrow n"; legenda curta ou "".
- grafico_funcao: {expressao, x, y, pontos, rotulo} — expressao em x, ex.: "x^2 - 4"; x e y = [min, max] ou []; pontos = [{x, y, rotulo}] ou [].
- diagrama: {forma, nos, ligacoes} — forma fluxo, ciclo ou mapa; nos = 2 a 6 [{id: "n1", texto}]; ligacoes = [{de, para, rotulo}] com ids dos nós, ou [] para ligar em sequência. JSON próprio: NUNCA Mermaid.
- figura: {peca, rotulos, legenda, partes, pintadas} — peca: celula, cromossomo, triangulo, atomo ou fracao (nenhuma outra). rotulos = [{parte, texto}]: celula "nucleo"; cromossomo "centromero" e "cromatide"; triangulo "a", "b", "c". partes/pintadas só na fracao; nas outras, 0.
Não use "seta" nem "destaque" nos slides. "area": use "superior" (o slide recorta o desenho sozinho).`;
}
