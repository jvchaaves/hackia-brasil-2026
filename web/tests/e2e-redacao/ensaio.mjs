// Ensaio de integração da redação no Meet (V19) · REPRODUZÍVEL, 100% local, sem serviço real.
// Opt-in: o nome não casa com tests/**/*.test.mjs, então `node --test` não roda isto sozinho.
//
// Rodar de web/:   node tests/e2e-redacao/ensaio.mjs            (veja docs/ensaio-redacao.md)
//
// O que sobe:
//   - banco falso (PostgREST em memória)  ← SUPABASE_URL do Next aponta para ele
//   - TutorIA falso                       ← TUTORIA_URL
//   - LiveKit falso (Twirp)               ← LIVEKIT_URL
//   - `next dev --webpack` num processo filho (numa cópia temporária de web/), com ambiente MÍNIMO montado aqui
//     (não herda o ambiente do shell, não lê .env real: sem chave de IA, sem Recall, sem Google)
//
// Códigos de saída: 0 tudo certo · 1 alguma falha · 2 só bloqueios (rota do V19 ainda inexistente).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, createWriteStream, existsSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { iniciarBanco, iniciarLivekit, iniciarTutoria } from "./stubs.mjs";
import * as F from "./fixtures.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(AQUI, "../..");
const TEMPO_PRONTO_MS = 180_000;
const TEMPO_REQ_MS = 150_000; // a primeira visita a cada rota compila no modo dev

// ------------------------------------------------------------------ util

const portaLivre = () =>
  new Promise((ok, erro) => {
    const s = createServer();
    s.once("error", erro);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Procura recursivamente uma string igual a `alvo` em qualquer lugar do JSON. */
function temString(valor, alvo) {
  if (typeof valor === "string") return valor === alvo;
  if (Array.isArray(valor)) return valor.some((v) => temString(v, alvo));
  if (valor && typeof valor === "object") return Object.values(valor).some((v) => temString(v, alvo));
  return false;
}
const json = (valor) => JSON.stringify(valor);

const resultados = [];
const bloqueios = new Set(); // chaves de pré-requisito que falharam
async function passo(nome, fn, { requer = [] } = {}) {
  const barrado = requer.find((r) => bloqueios.has(r));
  if (barrado) {
    resultados.push({ nome, estado: "PULADO", detalhe: `depende de "${barrado}"` });
    console.log(`SKIP  ${nome}  (depende de "${barrado}")`);
    return false;
  }
  try {
    const extra = await fn();
    resultados.push({ nome, estado: "PASS", detalhe: typeof extra === "string" ? extra : "" });
    console.log(`PASS  ${nome}${typeof extra === "string" ? `\n      ${extra}` : ""}`);
    return true;
  } catch (e) {
    const curto = (v) => {
      const t = json(v) ?? "undefined";
      return t.length > 160 ? `<${t.length} caracteres omitidos>` : t;
    };
    const detalhe = e instanceof assert.AssertionError ? `${e.message.split("\n")[0].slice(0, 400)}\n      esperado: ${curto(e.expected)}\n      obtido:   ${curto(e.actual)}` : (e?.bloqueio ? e.message : e?.stack ?? String(e));
    resultados.push({ nome, estado: e?.bloqueio ? "BLOQUEADO" : "FAIL", detalhe });
    console.log(`${e?.bloqueio ? "BLOCK" : "FAIL "} ${nome}\n      ${detalhe}`);
    return false;
  }
}
const bloquear = (mensagem) => Object.assign(new Error(mensagem), { bloqueio: true });

// ------------------------------------------------------------------ subir tudo

const banco = await iniciarBanco(F.semente());
const tutoria = await iniciarTutoria();
const livekit = await iniciarLivekit();
const porta = Number(process.env.ENSAIO_PORTA) || (await portaLivre());
const base = `http://127.0.0.1:${porta}`;
const logNext = join(tmpdir(), `ensaio-redacao-next-${process.pid}.log`);

// Ambiente mínimo e explícito: nada do shell do dev (chaves reais, .env exportado) chega ao servidor.
// Um .env* dentro de web/ seria lido pelo Next; o ensaio avisa se existir (valores de process.env ganham dele).
const ambiente = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  NEXT_TELEMETRY_DISABLED: "1",
  SUPABASE_URL: banco.url,
  SUPABASE_SERVICE_ROLE_KEY: "chave-falsa-de-ensaio",
  NEXT_PUBLIC_SUPABASE_URL: banco.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "chave-falsa-de-ensaio",
  CORRETOR_REDACAO: "tutoria",
  TUTORIA_URL: tutoria.url,
  LIVEKIT_URL: `ws://127.0.0.1:${livekit.porta}`,
  LIVEKIT_API_KEY: "chave-livekit-falsa",
  LIVEKIT_API_SECRET: "segredo-livekit-falso-de-ensaio-0123456789",
  CHAMADA_CHAVE: F.CHAVE_CHAMADA,
  PRESENCA: "simulada",
  // Qualquer chamada de IA de texto vai para uma porta fechada: falha na hora, não gasta nada.
  AI_PROVIDER: "ollama",
  OLLAMA_BASE_URL: "http://127.0.0.1:9",
};

let proc;
function encerrar() {
  if (proc && !proc.killed) {
    try {
      process.kill(-proc.pid, "SIGTERM");
    } catch {}
  }
}
process.on("SIGINT", () => (encerrar(), process.exit(130)));

// O Next trava um `next dev` por pasta (web/.next/dev/lock). Para não brigar com o servidor de quem está
// trabalhando na worktree (nem escrever em web/.next), o ensaio roda numa CÓPIA do código atual de web/
// (sem node_modules, .next, tests e .env*: nenhum .env real chega ao servidor), com o mesmo node_modules por symlink. Cada execução vê o código do momento.
const COPIA = join(tmpdir(), `ensaio-redacao-web-${process.pid}`);
function copiarWeb() {
  cpSync(WEB, COPIA, {
    recursive: true,
    filter: (origem) => !/\/(node_modules|\.next|tests)(\/|$)|\/\.env[^/]*$|tsbuildinfo$/.test(origem.slice(WEB.length)),
  });
  symlinkSync(realpathSync(join(WEB, "node_modules")), join(COPIA, "node_modules"));
}

async function iniciarNext() {
  if (!existsSync(join(WEB, "node_modules/next/dist/bin/next"))) throw new Error("node_modules/next não encontrado (rode de uma worktree com node_modules)");
  copiarWeb();
  const binNext = join(COPIA, "node_modules/next/dist/bin/next");
  const log = createWriteStream(logNext);
  // --webpack: o node_modules é symlink para fora da raiz do projeto, o que o Turbopack recusa.
  proc = spawn(process.execPath, [binNext, "dev", "--webpack", "-H", "127.0.0.1", "-p", String(porta)], {
    cwd: COPIA,
    env: ambiente,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let pronto = false;
  let saiu = null;
  proc.stdout.on("data", (d) => (log.write(d), /Ready|ready in/i.test(String(d)) && (pronto = true)));
  proc.stderr.on("data", (d) => log.write(d));
  proc.on("exit", (c) => (saiu = c));
  const limite = Date.now() + TEMPO_PRONTO_MS;
  while (!pronto && saiu === null && Date.now() < limite) await dormir(300);
  if (!pronto) throw new Error(saiu !== null ? `next dev saiu com código ${saiu}; veja ${logNext}` : `next dev não ficou pronto em ${TEMPO_PRONTO_MS / 1000}s; veja ${logNext}`);
  // "Ready" sai antes de o servidor aceitar conexões (e antes de falhas como o lock): confirma com uma requisição.
  for (let i = 0; i < 100; i++) {
    if (saiu !== null) throw new Error(`next dev saiu com código ${saiu} logo após o Ready; veja ${logNext}`);
    try {
      await fetch(`${base}/api/chamada/status`, { signal: AbortSignal.timeout(TEMPO_REQ_MS) });
      return;
    } catch {
      await dormir(300);
    }
  }
  throw new Error(`next dev não aceitou conexões; veja ${logNext}`);
}

async function pedir(caminho, { metodo = "GET", cookie, chave, corpo, cabecalhos = {} } = {}) {
  const h = { ...cabecalhos };
  if (cookie) h.cookie = `aluno_id=${cookie}`;
  if (chave) h["x-chamada-chave"] = chave;
  let body;
  if (corpo !== undefined) {
    body = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
    h["content-type"] = "application/json";
  }
  const r = await fetch(`${base}${caminho}`, { method: metodo, headers: h, body, redirect: "manual", signal: AbortSignal.timeout(TEMPO_REQ_MS) });
  const texto = await r.text();
  let dados = null;
  if ((r.headers.get("content-type") ?? "").includes("json")) {
    try {
      dados = JSON.parse(texto);
    } catch {}
  }
  return { status: r.status, tipo: r.headers.get("content-type") ?? "", local: r.headers.get("location"), texto, dados };
}

const postRedacao = (aulaId, opcoes) => pedir(`/api/aulas/${aulaId}/redacao`, { metodo: "POST", ...opcoes });
const getInterno = (consulta, opcoes) => pedir(`/api/chamada/redacao?${new URLSearchParams(consulta)}`, opcoes);
const eventosRedacao = () => banco.tabelas.eventos.filter((e) => e.tipo === "aula.redacao_corrigida");
const naoVazou = (resposta, segredo) => assert.equal(resposta.texto.includes(segredo), false, `a resposta vazou "${segredo}"`);

// ------------------------------------------------------------------ cenário

let codigo = 0;
try {
  if (/^(1|true)$/i.test(process.env.ENSAIO_VERBOSO ?? "")) console.log("ambiente do Next:", Object.keys(ambiente).join(", "));
  console.log(`Banco falso ${banco.url} · TutorIA falso ${tutoria.url} · LiveKit falso ${livekit.url}`);
  console.log(`Subindo next dev --webpack em ${base} (log: ${logNext}) ...`);
  await iniciarNext();
  console.log("Next pronto.\n");

  // ---------- 0. linha de base: rota que JÁ existe (T18/T25). Prova que cookie, TutorIA falso e banco falso funcionam.
  console.log("== 0. Linha de base (POST /api/redacao/correcao, existente) ==");
  await passo("base: cookie da Ana + {tema,texto} → correção do TutorIA falso, persistida em `redacoes`", async () => {
    const r = await pedir("/api/redacao/correcao", { metodo: "POST", cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 200, r.texto.slice(0, 300));
    assert.equal(r.dados.fonte, "tutoria");
    assert.equal(r.dados.pontuacao_total, F.NOTA_ESPERADA);
    assert.equal(r.dados.persistido, true);
    const linha = banco.tabelas.redacoes.find((l) => l.id === r.dados.id);
    assert.ok(linha, "linha em redacoes não encontrada");
    assert.equal(linha.aluno_id, F.ANA);
    assert.equal(linha.texto, F.TEXTO);
    assert.equal(tutoria.chamadas.at(-1).corpo.essay_text, F.TEXTO, "o TutorIA deve receber o texto com os parágrafos intactos");
  });
  banco.tabelas.redacoes.length = 0;
  tutoria.chamadas.length = 0;

  // ---------- 1. pré-voo do V19
  console.log("\n== 1. Rotas do V19 existem? ==");
  const v19Rota = await passo("pré-voo: POST /api/aulas/<id>/redacao existe (sem cookie responde 401 JSON, não 404 HTML)", async () => {
    const r = await postRedacao(F.AULA_ANA, { corpo: { tema: F.TEMA, texto: F.TEXTO } });
    if (r.status === 404 && r.tipo.includes("html")) throw bloquear("rota inexistente (404 HTML do Next): V19 ainda não implementou POST /api/aulas/[id]/redacao");
    assert.equal(r.status, 401, `esperado 401, veio ${r.status}: ${r.texto.slice(0, 200)}`);
    assert.ok(r.tipo.includes("json"), "401 deveria ser JSON");
  });
  if (!v19Rota) bloqueios.add("post");
  const v19Interna = await passo("pré-voo: GET /api/chamada/redacao existe (sem chave responde 401/503 JSON, não 404 HTML)", async () => {
    const r = await getInterno({ aula_id: F.AULA_ANA, id: F.ANA });
    if (r.status === 404 && r.tipo.includes("html")) throw bloquear("rota inexistente (404 HTML do Next): V19 ainda não implementou GET /api/chamada/redacao");
    assert.ok([401, 503].includes(r.status), `esperado 401/503, veio ${r.status}`);
  });
  if (!v19Interna) bloqueios.add("get");
  const v19Pagina = await passo("pré-voo: página /aulas/<id>/redacao existe (Ana abre com 200)", async () => {
    const r = await pedir(`/aulas/${F.AULA_ANA}/redacao`, { cookie: F.ANA });
    if (r.status === 404) throw bloquear("página inexistente: V19 ainda não implementou /aulas/[id]/redacao");
    assert.equal(r.status, 200);
  });
  if (!v19Pagina) bloqueios.add("pagina");

  // ---------- 2. recusas do POST (nada de TutorIA, nada persistido)
  console.log("\n== 2. POST /api/aulas/<id>/redacao: recusas ==");
  const semEfeitos = (rotulo) => {
    assert.equal(tutoria.chamadas.length, 0, `${rotulo}: o TutorIA não pode ser chamado`);
    assert.equal(eventosRedacao().length, 0, `${rotulo}: nada pode ser persistido`);
    assert.equal(banco.tabelas.redacoes.length, 0, `${rotulo}: nada pode ser persistido em redacoes`);
  };
  await passo("sem cookie → 401 e nada acontece", async () => {
    const r = await postRedacao(F.AULA_ANA, { corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 401);
    semEfeitos("sem cookie");
  }, { requer: ["post"] });
  await passo("cookie do Caio na aula da Ana → 403 (recusa cruzada) e nada acontece", async () => {
    const r = await postRedacao(F.AULA_ANA, { cookie: F.CAIO, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 403);
    semEfeitos("aluno errado");
  }, { requer: ["post"] });
  await passo("aula inexistente → 404; id que não é uuid → 404 (não 500)", async () => {
    const a = await postRedacao(F.AULA_INEXISTENTE, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(a.status, 404);
    const b = await postRedacao("nao-e-uuid", { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.ok([400, 404].includes(b.status), `id malformado deveria dar 400/404, deu ${b.status}`);
    semEfeitos("aula inexistente");
  }, { requer: ["post"] });
  await passo("aula já entregue (fora da chamada) → 409 e nada acontece", async () => {
    const r = await postRedacao(F.AULA_ENTREGUE, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 409);
    assert.equal(typeof r.dados?.erro, "string", "erro deveria vir como {erro: <código>}");
    assert.equal(tutoria.chamadas.length, 0);
    assert.equal(eventosRedacao().length, 0);
  }, { requer: ["post"] });
  await passo("campos extras no corpo (aluno_id, bot_id, fonte) são ignorados: o dono vem só do cookie", async () => {
    // corpo inválido de propósito (sem texto): prova só que nada do corpo muda quem é o aluno nem o resultado
    const r = await postRedacao(F.AULA_ANA, { cookie: F.CAIO, corpo: { tema: F.TEMA, texto: F.TEXTO, aluno_id: F.ANA } });
    assert.equal(r.status, 403, "aluno_id no corpo não pode trocar a identidade");
    semEfeitos("aluno_id forjado no corpo");
  }, { requer: ["post"] });
  await passo("corpo inválido → 400: sem tema, tema em branco, sem texto, texto em branco, JSON quebrado", async () => {
    const casos = [
      { texto: F.TEXTO },
      { tema: "   ", texto: F.TEXTO },
      { tema: F.TEMA },
      { tema: F.TEMA, texto: "   \n  " },
      "{isto não é json",
    ];
    for (const corpo of casos) {
      const r = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo });
      assert.equal(r.status, 400, `corpo ${json(corpo)} → ${r.status}`);
    }
    semEfeitos("corpo inválido");
  }, { requer: ["post"] });

  // ---------- 3. caminho feliz
  console.log("\n== 3. Caminho feliz: cadastro (aula+cookie) → envio → correção → persistência ==");
  let idRedacao = null;
  let respostaPost = null;
  const feliz = await passo("POST {tema,texto} (Ana, aula dela) → 201 {id,entregue,fonte:'tutoria'}; TutorIA recebe o texto literal", async () => {
    respostaPost = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(respostaPost.status, 201, respostaPost.texto.slice(0, 400));
    assert.equal(respostaPost.dados.fonte, "tutoria");
    assert.equal(typeof respostaPost.dados.id, "string");
    assert.ok(respostaPost.dados.id.length > 0);
    assert.equal(typeof respostaPost.dados.entregue, "boolean");
    idRedacao = respostaPost.dados.id;
    assert.equal(tutoria.chamadas.length, 1, "exatamente 1 chamada ao TutorIA");
    assert.deepEqual(tutoria.chamadas[0].corpo, { essay_theme: F.TEMA, essay_text: F.TEXTO });
    return `resposta: ${json(respostaPost.dados)}`;
  }, { requer: ["post"] });
  if (!feliz) bloqueios.add("feliz");

  await passo("persistido: evento privado `aula.redacao_corrigida` {id,tema,texto,correcao} + linha em `redacoes` (mesmo id, dono Ana)", async () => {
    const eventos = eventosRedacao();
    assert.equal(eventos.length, 1, "exatamente 1 evento");
    const ev = eventos[0];
    assert.equal(ev.aula_id, F.AULA_ANA);
    assert.equal(ev.dados.id, idRedacao, "dados.id deve ser o id devolvido ao aluno");
    assert.equal(ev.dados.tema, F.TEMA);
    assert.equal(ev.dados.texto, F.TEXTO, "texto original, parágrafos preservados, sem reescrita");
    assert.equal(ev.dados.correcao.fonte, "tutoria");
    assert.equal(ev.dados.correcao.pontuacao_total, F.NOTA_ESPERADA);
    assert.equal(Object.keys(ev.dados.correcao.competencias).length, 5);
    assert.equal(ev.processado_em ?? null, null, "o evento nasce pendente (nenhum worker o consumiu)");
    const linha = banco.tabelas.redacoes.find((l) => l.id === idRedacao);
    assert.ok(linha, "a redação também deveria estar em `redacoes` (histórico do aluno), com o mesmo id");
    assert.equal(linha.aluno_id, F.ANA);
    assert.equal(linha.texto, F.TEXTO);
    assert.equal(linha.correcao.fonte, "tutoria");
    return `evento ${ev.id} · redacoes ${linha.id}`;
  }, { requer: ["feliz"] });

  await passo("sala REAL avisada: SendData em `aula_<id>`, tópico `redacao`, payload só {id} (sem texto, sem tema, sem nota)", async () => {
    const pacotes = livekit.pacotes();
    assert.equal(pacotes.length, 1, `esperado 1 SendData, veio ${pacotes.length}; chamadas: ${json(livekit.chamadas.map((c) => c.caminho))}`);
    const [p] = pacotes;
    assert.equal(p.room, F.SALA_LIVEKIT(F.AULA_ANA));
    assert.equal(p.topic, "redacao");
    assert.deepEqual(p.dados, { id: idRedacao });
    assert.equal(respostaPost.dados.entregue, true, "`entregue` deveria ser true quando o pacote foi enviado");
    const bruto = json(p.bruto);
    for (const proibido of [F.TEMA, F.GRIFO_LITERAL, "pontuacao_total"]) assert.equal(bruto.includes(proibido), false, `o pacote não pode conter "${proibido}"`);
  }, { requer: ["feliz"] });

  // ---------- 4. GET interno (agente)
  console.log("\n== 4. GET interno /api/chamada/redacao (o agente recupera os dados) ==");
  const consulta = () => ({ aula_id: F.AULA_ANA, id: idRedacao });
  await passo("com x-chamada-chave → 200 com tema, texto original e correção do TutorIA", async () => {
    const r = await getInterno(consulta(), { chave: F.CHAVE_CHAMADA });
    assert.equal(r.status, 200, r.texto.slice(0, 400));
    assert.ok(r.dados, "resposta deveria ser JSON");
    assert.ok(temString(r.dados, F.TEXTO), "texto original completo (com \\n\\n) deveria estar na resposta");
    assert.ok(temString(r.dados, F.TEMA), "tema deveria estar na resposta");
    assert.ok(r.dados && json(r.dados).includes('"pontuacao_total":720'), "correção do TutorIA deveria estar na resposta");
    assert.ok(temString(r.dados, "tutoria"), "a fonte da correção deveria estar na resposta");
    return `formato: ${Object.keys(r.dados).join(", ")}`;
  }, { requer: ["get", "feliz"] });
  await passo("sem chave → 401/503; chave errada → 401; cookie da Ana SEM chave não basta", async () => {
    const semChave = await getInterno(consulta());
    assert.ok([401, 503].includes(semChave.status), `sem chave deu ${semChave.status}`);
    naoVazou(semChave, F.TEXTO.slice(0, 40));
    const errada = await getInterno(consulta(), { chave: "chave-errada" });
    assert.equal(errada.status, 401);
    naoVazou(errada, F.TEXTO.slice(0, 40));
    const comCookie = await getInterno(consulta(), { cookie: F.ANA });
    assert.ok([401, 503].includes(comCookie.status), `cookie sem chave deu ${comCookie.status}`);
    naoVazou(comCookie, F.TEXTO.slice(0, 40));
  }, { requer: ["get", "feliz"] });
  await passo("recusa cruzada: id da Ana com aula do Caio → 404; id inexistente → 404; sem aula_id → 400; id malformado → 400/404; sem id → só a mais recente DA PRÓPRIA aula", async () => {
    const cruzada = await getInterno({ aula_id: F.AULA_CAIO, id: idRedacao }, { chave: F.CHAVE_CHAMADA });
    assert.equal(cruzada.status, 404, `redação da Ana pedida pela aula do Caio deu ${cruzada.status}`);
    naoVazou(cruzada, F.TEXTO.slice(0, 40));
    const inexistente = await getInterno({ aula_id: F.AULA_ANA, id: "c0000000-0000-4000-8000-0000000000ff" }, { chave: F.CHAVE_CHAMADA });
    assert.equal(inexistente.status, 404);
    // `id` é opcional (contrato atual de lerRedacao): sem ele, vale a redação mais recente da aula pedida.
    const semId = await getInterno({ aula_id: F.AULA_ANA }, { chave: F.CHAVE_CHAMADA });
    assert.equal(semId.status, 200, semId.texto.slice(0, 200));
    assert.equal(semId.dados.id, idRedacao, "sem id deveria devolver a redação mais recente da aula da Ana");
    const semIdSemRedacao = await getInterno({ aula_id: F.AULA_ENTREGUE }, { chave: F.CHAVE_CHAMADA });
    assert.equal(semIdSemRedacao.status, 404, "aula sem redação, sem id → 404");
    const semAula = await getInterno({ id: idRedacao }, { chave: F.CHAVE_CHAMADA });
    assert.equal(semAula.status, 400);
    const malformado = await getInterno({ aula_id: "x", id: "y" }, { chave: F.CHAVE_CHAMADA });
    assert.ok([400, 404].includes(malformado.status), `malformado deu ${malformado.status}`);
  }, { requer: ["get", "feliz"] });
  await passo("redação de OUTRO aluno (Caio) pedida com a aula da Ana → 404, sem vazar o texto dele", async () => {
    const idCaio = "c0000000-0000-4000-8000-000000000001";
    banco.tabelas.eventos.push({
      id: idCaio,
      tipo: "aula.redacao_corrigida",
      aula_id: F.AULA_CAIO,
      dados: { id: idCaio, tema: F.REDACAO_DO_CAIO.tema, texto: F.REDACAO_DO_CAIO.texto, correcao: F.REDACAO_DO_CAIO.correcao },
      criado_em: new Date().toISOString(),
      processado_em: null,
    });
    banco.tabelas.redacoes.push({ ...F.REDACAO_DO_CAIO });
    const r = await getInterno({ aula_id: F.AULA_ANA, id: idCaio }, { chave: F.CHAVE_CHAMADA });
    assert.equal(r.status, 404);
    naoVazou(r, F.SEGREDO_DO_CAIO);
    const semId = await getInterno({ aula_id: F.AULA_ANA }, { chave: F.CHAVE_CHAMADA });
    assert.equal(semId.status, 200);
    naoVazou(semId, F.SEGREDO_DO_CAIO); // sem id, a mais recente da aula da Ana não pode ser a do Caio
    const certa = await getInterno({ aula_id: F.AULA_CAIO, id: idCaio }, { chave: F.CHAVE_CHAMADA });
    assert.equal(certa.status, 200, "a mesma redação, pela aula do Caio, deveria abrir (controle do teste)");
  }, { requer: ["get", "feliz"] });

  // ---------- 5. falhas que a demo aguenta
  console.log("\n== 5. Falhas que a demo precisa aguentar ==");
  await passo("dois envios ao mesmo tempo na mesma aula → um 201 e um 409 (uma correção por vez), TutorIA chamado 1 vez", async () => {
    tutoria.modo = "lento";
    tutoria.atrasoMs = 1500;
    const antesChamadas = tutoria.chamadas.length;
    const antes = eventosRedacao().length;
    const pedido = () => postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    const rs = await Promise.all([pedido(), pedido()]);
    tutoria.modo = "ok";
    assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409], rs.map((r) => `${r.status} ${r.texto.slice(0, 120)}`).join(" | "));
    assert.equal(tutoria.chamadas.length - antesChamadas, 1);
    assert.equal(eventosRedacao().length - antes, 1);
  }, { requer: ["feliz"] });
  await passo("TutorIA lento (2 s) → ainda responde fonte 'tutoria'", async () => {
    tutoria.modo = "lento";
    tutoria.atrasoMs = 2000;
    const antes = eventosRedacao().length;
    const t0 = Date.now();
    const r = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    const ms = Date.now() - t0;
    tutoria.modo = "ok";
    assert.equal(r.status, 201, r.texto.slice(0, 300));
    assert.equal(r.dados.fonte, "tutoria");
    assert.equal(eventosRedacao().length, antes + 1);
    return `levou ${ms} ms`;
  }, { requer: ["feliz"] });
  await passo("TutorIA fora do ar (500) → 201 com fonte 'simulada_fallback', persistida com a mesma fonte (3 tentativas)", async () => {
    tutoria.modo = "erro";
    const antesChamadas = tutoria.chamadas.length;
    const antesEventos = eventosRedacao().length;
    const t0 = Date.now();
    const r = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    const ms = Date.now() - t0;
    tutoria.modo = "ok";
    assert.equal(r.status, 201, r.texto.slice(0, 300));
    assert.equal(r.dados.fonte, "simulada_fallback");
    assert.equal(tutoria.chamadas.length - antesChamadas, 3, "retry: 3 tentativas ao TutorIA");
    const novos = eventosRedacao().slice(antesEventos);
    assert.equal(novos.length, 1);
    assert.equal(novos[0].dados.correcao.fonte, "simulada_fallback");
    return `levou ${ms} ms (backoff com jitter)`;
  }, { requer: ["feliz"] });
  await passo("o GET interno devolve a fonte simulada (o agente precisa dela para não apresentar nota simulada)", async () => {
    const ev = eventosRedacao().find((e) => e.dados.correcao.fonte === "simulada_fallback");
    assert.ok(ev, "evento simulado não encontrado (passo anterior falhou?)");
    const r = await getInterno({ aula_id: F.AULA_ANA, id: ev.dados.id }, { chave: F.CHAVE_CHAMADA });
    assert.equal(r.status, 200);
    assert.ok(temString(r.dados, "simulada_fallback"), "fonte 'simulada_fallback' deveria aparecer na resposta");
  }, { requer: ["get", "feliz"] });
  await passo("LiveKit fora do ar → a correção continua salva e `entregue` vira false (não é 500)", async () => {
    await livekit.fechar();
    const antes = eventosRedacao().length;
    const r = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 201, r.texto.slice(0, 300));
    assert.equal(r.dados.entregue, false);
    assert.equal(eventosRedacao().length, antes + 1, "a correção deve ficar salva mesmo sem avisar a sala");
  }, { requer: ["feliz"] });
  await passo("limite de 5 correções por aula por hora → o 6º envio dá 429 sem chamar o TutorIA", async () => {
    const antes = tutoria.chamadas.length;
    const total = eventosRedacao().filter((e) => e.aula_id === F.AULA_ANA).length;
    assert.equal(total, 5, `pré-condição: 5 correções da aula da Ana já feitas neste ensaio (há ${total})`);
    const r = await postRedacao(F.AULA_ANA, { cookie: F.ANA, corpo: { tema: F.TEMA, texto: F.TEXTO } });
    assert.equal(r.status, 429, r.texto.slice(0, 200));
    assert.equal(tutoria.chamadas.length, antes, "o TutorIA não pode ser chamado acima do limite");
  }, { requer: ["feliz"] });
  await passo("POST interno /api/chamada/redacao (link no chat): sem chave 401; com chave e Recall simulado → 503; aula_id ruim → 400", async () => {
    const corpo = { aula_id: F.AULA_ANA };
    const sem = await pedir("/api/chamada/redacao", { metodo: "POST", corpo });
    assert.equal(sem.status, 401);
    const cookie = await pedir("/api/chamada/redacao", { metodo: "POST", corpo, cookie: F.ANA });
    assert.equal(cookie.status, 401, "o cookie do aluno não substitui a chave do agente");
    const ruim = await pedir("/api/chamada/redacao", { metodo: "POST", corpo: { aula_id: "x" }, chave: F.CHAVE_CHAMADA });
    assert.equal(ruim.status, 400);
    const simulado = await pedir("/api/chamada/redacao", { metodo: "POST", corpo, chave: F.CHAVE_CHAMADA });
    assert.equal(simulado.status, 503, "sem Recall de verdade não há chat para escrever (PRESENCA=simulada)");
    assert.equal(simulado.dados?.erro, "recall_nao_configurado");
  }, { requer: ["get"] });

  // ---------- 6. pós-aula
  console.log("\n== 6. Pós-aula: página de envio e caderno com grifo/revisão ==");
  await passo("página /aulas/<id>/redacao: Ana vê o formulário (textarea) · Caio não vê o formulário da aula da Ana", async () => {
    const ana = await pedir(`/aulas/${F.AULA_ANA}/redacao`, { cookie: F.ANA });
    assert.equal(ana.status, 200);
    assert.match(ana.texto, /<textarea/i, "a página deveria ter um textarea para colar a redação");
    const anonimo = await pedir(`/aulas/${F.AULA_ANA}/redacao`);
    assert.equal(/<textarea/i.test(anonimo.texto), false, "sem cookie não pode haver formulário");
    const caio = await pedir(`/aulas/${F.AULA_ANA}/redacao`, { cookie: F.CAIO });
    assert.equal(/<textarea/i.test(caio.texto), false, `Caio recebeu o formulário da aula da Ana (status ${caio.status})`);
  }, { requer: ["pagina"] });

  // A aula termina e o pós-aula a entrega: o caderno só abre para aula `entregue`. Usamos a MESMA aula da Ana,
  // com os eventos de redação que o envio real acabou de gravar (nada semeado à mão para as redações).
  banco.tabelas.aulas.find((a) => a.id === F.AULA_ANA).estado = "entregue";
  // O quadro (folhas) também mostra o grifo ao vivo; as contagens do documento olham só a seção da redação.
  const caderno = async (cookie = F.ANA) => {
    const r = await pedir(`/aulas/${F.AULA_ANA}/caderno`, { cookie });
    const i = r.texto.indexOf("data-redacoes");
    return { ...r, secao: i >= 0 ? r.texto.slice(i) : "" };
  };
  const REVISAO = "A leitura perdeu espaço para as telas, mas ainda pode voltar à rotina dos jovens";
  const marca = (id, conteudo) => ({ id, tipo: "texto", area: "centro", conteudo });
  const semearQuadro = (...elementos) => {
    banco.tabelas.quadro_eventos.length = 0;
    elementos.forEach((el, i) =>
      banco.tabelas.quadro_eventos.push({ aula_id: F.AULA_ANA, seq: i, payload: { v: 1, seq: i, tipo: "desenhar", elementos: [el] }, criado_em: new Date().toISOString() }),
    );
  };
  const marcado = (html, trecho) => new RegExp(`<mark[^>]*>\\s*${trecho}\\s*</mark>`, "i").test(html);

  await passo("caderno (controle): aula entregue, quadro sem redação → a dona abre com 200", async () => {
    semearQuadro({ id: "t1", tipo: "titulo", conteudo: { texto: "Revisão de redação (ensaio)" } });
    const r = await caderno();
    assert.equal(r.status, 200);
    assert.ok(r.texto.includes("Revisão de redação (ensaio)"));
  }, { requer: ["feliz"] });
  const secao = await passo("caderno: redação enviada na chamada aparece com o texto original completo, em parágrafos, ainda sem grifo", async () => {
    const r = await caderno();
    assert.equal(r.status, 200);
    assert.match(r.texto, /Texto original do aluno/, "o caderno deveria ter a seção da redação revisada na aula (data-redacoes)");
    for (const p of F.PARAGRAFOS) assert.ok(r.texto.includes(p.replace(/&/g, "&amp;")), `parágrafo ausente: ${p.slice(0, 40)}…`);
    assert.equal(r.texto.includes("<mark"), false, "sem pedido de grifo no quadro, nada é grifado");
  }, { requer: ["feliz"] });
  if (!secao) bloqueios.add("secao");
  const grifado = await passo("caderno: grifo literal do quadro (redacao_id + paragrafo + grifo + competencia + revisao) → <mark> no trecho certo, competência e tentativa do aluno", async () => {
    semearQuadro(marca("rd-1", { redacao_id: idRedacao, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: F.GRIFO_LITERAL, competencia: "3", revisao: REVISAO }));
    const r = await caderno();
    assert.equal(r.status, 200);
    assert.ok(marcado(r.texto, F.GRIFO_LITERAL), "o trecho literal deveria estar dentro de <mark>");
    assert.ok(r.texto.includes("Competência 3"), "a competência deveria aparecer");
    assert.ok(r.texto.includes(REVISAO), "a tentativa do aluno deveria aparecer");
    assert.ok(r.texto.includes("Nos últimos anos,") && r.texto.includes("na rotina dos jovens brasileiros"), "o parágrafo original continua inteiro em volta do grifo");
    assert.ok(r.texto.includes(F.PARAGRAFOS[1]), "os outros parágrafos continuam sem grifo");
    const marcas = r.secao.match(/<mark/g) ?? [];
    assert.equal(marcas.length, 1, "exatamente um trecho grifado");
  }, { requer: ["feliz", "secao"] });
  await passo("caderno: nenhuma nota nem diagnóstico numérico do TutorIA vaza na página", async () => {
    const r = await caderno();
    assert.equal(r.texto.includes("pontuacao_total"), false, "a página mostra pontuacao_total");
    assert.equal(r.secao.includes("720"), false, "a seção da redação mostra a nota 720");
  }, { requer: ["feliz", "secao"] });
  await passo("caderno: duas tentativas do aluno no MESMO trecho → as duas preservadas, em ordem; o original não é sobrescrito", async () => {
    const SEGUNDA = "Hoje o livro disputa a atenção com as telas, mas pode reconquistar o jovem";
    semearQuadro(
      marca("rd-1", { redacao_id: idRedacao, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: F.GRIFO_LITERAL, competencia: "3", revisao: REVISAO }),
      marca("rd-2", { redacao_id: idRedacao, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: F.GRIFO_LITERAL, competencia: "3", revisao: SEGUNDA }),
    );
    const r = await caderno();
    const a = r.secao.indexOf(REVISAO);
    const b = r.secao.indexOf(SEGUNDA);
    assert.ok(a >= 0 && b > a, `as duas tentativas deveriam aparecer em ordem (posições ${a}, ${b})`);
    assert.ok(r.texto.includes("Tentativa 1") && r.texto.includes("Tentativa 2"));
    assert.equal((r.secao.match(/<mark/g) ?? []).length, 1, "o mesmo trecho não é grifado duas vezes");
  }, { requer: ["feliz", "secao"] });
  await passo("caderno: grifo que NÃO é trecho literal, trecho repetido ou redacao_id de outro aluno → nada é marcado, página abre", async () => {
    const INVENTADO = "frase que o tutor inventou e não está no texto";
    semearQuadro(
      marca("x-1", { redacao_id: idRedacao, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: INVENTADO, competencia: "3" }),
      marca("x-2", { redacao_id: idRedacao, paragrafo: 2, grifo: "o" }), // aparece várias vezes no parágrafo
      marca("x-3", { redacao_id: "c0000000-0000-4000-8000-000000000001", paragrafo: 1, grifo: F.GRIFO_LITERAL }), // redação do Caio
      marca("x-4", { paragrafo: 1, grifo: F.GRIFO_LITERAL }), // sem redacao_id e há várias redações na aula: ambíguo
      marca("x-5", { redacao_id: idRedacao, paragrafo: 1, texto: "texto que não é o parágrafo", grifo: F.GRIFO_LITERAL }), // `texto` diverge do parágrafo
    );
    const r = await caderno();
    assert.equal(r.status, 200, "página não pode cair por causa de marcas inválidas");
    assert.equal((r.texto.match(/<mark/g) ?? []).length, 0, "nenhuma das cinco marcas pode grifar nada");
  }, { requer: ["feliz", "secao"] });
  await passo("caderno: redação com correção simulada é rotulada e não mostra comentário de competência como avaliação", async () => {
    const ev = eventosRedacao().find((e) => e.aula_id === F.AULA_ANA && e.dados.correcao.fonte === "simulada_fallback");
    assert.ok(ev, "evento simulado não encontrado (passo anterior falhou?)");
    semearQuadro(marca("s-1", { redacao_id: ev.dados.id, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: F.GRIFO_LITERAL, competencia: "3" }));
    const r = await caderno();
    assert.match(r.texto, /Correção simulada/);
    // o comentário fixo da correção simulada para a competência 3 não pode aparecer ao lado do grifo da redação simulada
    const fixo = "Os argumentos são válidos, mas o repertório fica genérico";
    const bloco = r.texto.split(`data-redacao="${ev.dados.id}"`)[1]?.split("</article>")[0] ?? "";
    assert.ok(bloco.length > 0, "bloco da redação simulada não encontrado");
    assert.equal(bloco.includes(fixo), false, "comentário simulado apresentado como diagnóstico");
  }, { requer: ["feliz", "secao"] });
  await passo("caderno: Caio (outro aluno) não lê o caderno da Ana, nem texto, nem tema, nem tentativa", async () => {
    semearQuadro(marca("rd-1", { redacao_id: idRedacao, paragrafo: 1, texto: F.PARAGRAFOS[0], grifo: F.GRIFO_LITERAL, competencia: "3", revisao: REVISAO }));
    const r = await caderno(F.CAIO);
    for (const segredo of [F.GRIFO_LITERAL, REVISAO, F.TEMA, F.PARAGRAFOS[1]]) naoVazou(r, segredo);
    const anonimo = await caderno("");
    for (const segredo of [F.GRIFO_LITERAL, REVISAO, F.TEMA]) naoVazou(anonimo, segredo);
  }, { requer: ["feliz"] });
  void grifado;
} catch (e) {
  console.error(`\nERRO DO ENSAIO: ${e?.stack ?? e}`);
  codigo = 1;
} finally {
  encerrar();
  await Promise.allSettled([banco.fechar(), tutoria.fechar(), livekit.fechar()]);
  await dormir(500); // deixa o next dev soltar os arquivos antes de apagar a cópia
  rmSync(COPIA, { recursive: true, force: true });
}

// ------------------------------------------------------------------ resumo

const conta = (estado) => resultados.filter((r) => r.estado === estado).length;
console.log(`\n==== resumo: ${conta("PASS")} PASS · ${conta("FAIL")} FAIL · ${conta("BLOQUEADO")} BLOQUEADO · ${conta("PULADO")} PULADO ====`);
console.log(`log do next dev: ${logNext}`);
if (conta("FAIL") > 0) codigo = 1;
else if (codigo === 0 && conta("BLOQUEADO") > 0) codigo = 2;
process.exit(codigo);
