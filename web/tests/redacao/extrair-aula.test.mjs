// V19 · Extração da redação da aula: posse antes dos bytes, bytes antes da IA,
// parágrafos preservados. Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  MAX_BYTES_REDACAO,
  MAX_PAGINAS_PDF,
  SemProvedorExtracao,
  detectarTipo,
  extrairRedacaoDaAula,
  juntarParagrafos,
  normalizarParagrafos,
  textoDaTranscricao,
  validarArquivo,
  validarTranscricao,
  verificarPosse,
} = await import("../../src/redacao/extrair-aula.ts");

const ANA = "aluno-ana";
const CAIO = "aluno-caio";
const aula = (aluno_id = ANA, estado = "em_andamento") => ({ id: "aula-1", aluno_id, estado });

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const WEBP = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ");
const HEIC = new TextEncoder().encode("\u0000\u0000\u0000\u0018ftypheic\u0000\u0000");
const utf8 = (s) => new TextEncoder().encode(s);
const pdf = (paginas) => utf8(`%PDF-1.7\n${Array.from({ length: paginas }, (_, i) => `${i + 3} 0 obj << /Type /Page /Parent 2 0 R >>`).join("\n")}\n2 0 obj << /Type /Pages /Count ${paginas} >>\n%%EOF`);

const transcricao = (extra = {}) => ({ legivel: true, titulo: "", paragrafos: ["Primeiro parágrafo.", "Segundo parágrafo."], ilegiveis: 0, ...extra });

/** Dependências falsas que registram o que foi chamado. */
function deps({ aulaRes = { ok: true, dados: aula() }, arquivo = { ok: true, bytes: PNG, nome: "f.png", mime: "image/png" }, transcrever } = {}) {
  const chamadas = { lerArquivo: 0, transcrever: [] };
  return {
    chamadas,
    buscarAula: async () => aulaRes,
    lerArquivo: async () => (chamadas.lerArquivo++, arquivo),
    transcrever: async (a) => {
      chamadas.transcrever.push(a);
      if (transcrever) return transcrever(a);
      return { transcricao: validarTranscricao(transcricao()), fonte: "anthropic" };
    },
  };
}

test("tipo vem dos bytes: PNG, JPEG, WebP, PDF, HEIC e desconhecido", () => {
  assert.equal(detectarTipo(PNG), "image/png");
  assert.equal(detectarTipo(JPG), "image/jpeg");
  assert.equal(detectarTipo(WEBP), "image/webp");
  assert.equal(detectarTipo(pdf(1)), "application/pdf");
  assert.equal(detectarTipo(HEIC), "heic");
  assert.equal(detectarTipo(utf8("Olá")), "desconhecido");
});

test("validação: vazio, acima de 3 MB, HEIC, binário disfarçado e PDF longo são recusados", () => {
  assert.equal(validarArquivo(new Uint8Array()).erro, "arquivo_vazio");
  const grande = new Uint8Array(MAX_BYTES_REDACAO + 1);
  grande.set(PNG);
  assert.equal(validarArquivo(grande).erro, "arquivo_grande");
  assert.equal(validarArquivo(HEIC, { nome: "IMG.HEIC", mime: "image/heic" }).erro, "tipo_nao_suportado");
  // Mime de imagem com bytes que não são imagem: não vira imagem nem texto.
  assert.equal(validarArquivo(utf8("<svg onload=x>"), { nome: "a.svg", mime: "image/svg+xml" }).erro, "tipo_nao_suportado");
  assert.equal(validarArquivo(Uint8Array.from([0x41, 0, 0x42]), { nome: "a.txt", mime: "text/plain" }).erro, "texto_invalido");
  assert.equal(validarArquivo(pdf(MAX_PAGINAS_PDF + 1)).erro, "pdf_muitas_paginas");
  assert.equal(validarArquivo(pdf(MAX_PAGINAS_PDF)).ok, true);
});

test("imagem e PDF válidos viram base64 fiel aos bytes", () => {
  const r = validarArquivo(PNG, { mime: "application/octet-stream" });
  assert.equal(r.arquivo.tipo, "imagem");
  assert.equal(r.arquivo.midia, "image/png");
  assert.deepEqual(Uint8Array.from(Buffer.from(r.arquivo.base64, "base64")), PNG);
  const p = validarArquivo(pdf(2));
  assert.equal(p.arquivo.tipo, "pdf");
  assert.equal(p.arquivo.paginas, 2);
});

test(".txt: UTF-8 com BOM e Windows-1252 decodificam; parágrafos preservados", () => {
  const r = validarArquivo(utf8("\uFEFFA educação é direito.\r\n\r\nMas falta acesso.\r\n"), { nome: "r.txt", mime: "text/plain" });
  assert.equal(r.arquivo.texto, "A educação é direito.\n\nMas falta acesso.");
  const latin = Uint8Array.from([0x45, 0x64, 0x75, 0x63, 0x61, 0xe7, 0xe3, 0x6f]); // "Educação" em cp1252
  assert.equal(validarArquivo(latin, { nome: "r.txt", mime: "" }).arquivo.texto, "Educação");
});

test("parágrafos: linha em branco separa e quebra de margem junta; sem linha em branco, cada linha é um parágrafo", () => {
  assert.deepEqual(normalizarParagrafos("Linha um\nquebrada  na margem.\n\n\n  Segundo   parágrafo. \n"), ["Linha um quebrada na margem.", "Segundo parágrafo."]);
  assert.deepEqual(normalizarParagrafos("Intro.\nDesenvolvimento.\nConclusão."), ["Intro.", "Desenvolvimento.", "Conclusão."]);
  assert.equal(juntarParagrafos(["a", "  ", "b "]), "a\n\nb");
  // Palavras e erros do aluno ficam intactos.
  assert.deepEqual(normalizarParagrafos("Agente ve que , a escola"), ["Agente ve que , a escola"]);
});

test("transcrição: fora do formato lança; item com linha em branco vira dois parágrafos; [ilegível] é contado", () => {
  for (const ruim of [null, [], "texto", { legivel: "sim", paragrafos: [] }, { legivel: true, paragrafos: [1] }]) {
    assert.throws(() => validarTranscricao(ruim));
  }
  const t = validarTranscricao({ legivel: true, titulo: " Título ", paragrafos: ["A\nB.\n\nC [ilegível] D.", ""], ilegiveis: 0 });
  assert.deepEqual(t.paragrafos, ["A B.", "C [ilegível] D."]);
  assert.equal(t.ilegiveis, 1);
  assert.equal(textoDaTranscricao(t), "Título\n\nA B.\n\nC [ilegível] D.");
  assert.equal(validarTranscricao({ legivel: true, titulo: "", paragrafos: [], ilegiveis: 0 }).legivel, false);
});

test("posse: dono estrito, sessão vazia não vale, cancelada não recebe", () => {
  assert.deepEqual(verificarPosse(aula(), ANA), { ok: true });
  assert.equal(verificarPosse(aula(CAIO), ANA).motivo, "outro_aluno");
  assert.equal(verificarPosse(aula(null), ANA).motivo, "outro_aluno");
  assert.equal(verificarPosse(aula(""), "").motivo, "outro_aluno");
  assert.equal(verificarPosse(null, ANA).motivo, "sem_aula");
  assert.equal(verificarPosse(aula(ANA, "cancelada"), ANA).motivo, "aula_cancelada");
  for (const estado of ["agendada", "preparada", "em_andamento", "concluida", "entregue"]) {
    assert.equal(verificarPosse(aula(ANA, estado), ANA).ok, true, estado);
  }
});

test("sem sessão, aula de outro, cancelada ou banco fora: o corpo nem é lido e nada vai para a IA", async () => {
  const casos = [
    [null, {}, 401, "nao_autenticado"],
    [ANA, { aulaRes: { ok: true, dados: aula(CAIO) } }, 403, "outro_aluno"],
    [ANA, { aulaRes: { ok: true, dados: null } }, 404, "sem_aula"],
    [ANA, { aulaRes: { ok: true, dados: aula(ANA, "cancelada") } }, 409, "aula_cancelada"],
    [ANA, { aulaRes: { ok: false, erro: "timeout" } }, 503, "banco"],
  ];
  for (const [aluno, opcoes, status, codigo] of casos) {
    const d = deps(opcoes);
    const r = await extrairRedacaoDaAula(aluno, "aula-1", d);
    assert.equal(r.status, status, codigo);
    assert.equal(r.corpo.erro, codigo);
    assert.equal(typeof r.corpo.mensagem, "string");
    assert.equal(d.chamadas.lerArquivo, 0, codigo);
    assert.deepEqual(d.chamadas.transcrever, [], codigo);
  }
});

test("bytes inválidos ou corpo ruim: recusa antes da IA", async () => {
  const casos = [
    [{ ok: false, erro: "arquivo_grande" }, 413],
    [{ ok: false, erro: "arquivo_ausente" }, 400],
    [{ ok: false, erro: "corpo_invalido" }, 400],
    [{ ok: true, bytes: HEIC, nome: "a.heic", mime: "image/heic" }, 415],
    [{ ok: true, bytes: utf8("<html>"), nome: "a.html", mime: "text/html" }, 415],
  ];
  for (const [arquivo, status] of casos) {
    const d = deps({ arquivo });
    const r = await extrairRedacaoDaAula(ANA, "aula-1", d);
    assert.equal(r.status, status);
    assert.deepEqual(d.chamadas.transcrever, []);
  }
});

test(".txt é lido no servidor, sem IA", async () => {
  const d = deps({ arquivo: { ok: true, bytes: utf8("Intro.\n\nConclusão."), nome: "r.txt", mime: "text/plain" } });
  const r = await extrairRedacaoDaAula(ANA, "aula-1", d);
  assert.deepEqual(r, { status: 200, corpo: { texto: "Intro.\n\nConclusão.", paragrafos: 2, tipo: "texto", fonte: "arquivo_texto", ilegiveis: 0 } });
  assert.deepEqual(d.chamadas.transcrever, []);
});

test("foto: vai para o transcritor uma vez e volta em parágrafos, com título primeiro", async () => {
  const d = deps({ transcrever: async () => ({ transcricao: validarTranscricao(transcricao({ titulo: "Educação", ilegiveis: 2 })), fonte: "openai" }) });
  const r = await extrairRedacaoDaAula(ANA, "aula-1", d);
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, { texto: "Educação\n\nPrimeiro parágrafo.\n\nSegundo parágrafo.", paragrafos: 3, tipo: "imagem", fonte: "openai", ilegiveis: 2 });
  assert.equal(d.chamadas.transcrever.length, 1);
  assert.equal(d.chamadas.transcrever[0].midia, "image/png");
});

test("falhas da leitura: sem provedor → 503, erro → 502, ilegível → 422", async () => {
  const casos = [
    [async () => { throw new SemProvedorExtracao(); }, 503, "extracao_indisponivel"],
    [async () => { throw new Error("rede"); }, 502, "extracao_falhou"],
    [async () => ({ transcricao: validarTranscricao({ legivel: false, titulo: "", paragrafos: [], ilegiveis: 0 }), fonte: "anthropic" }), 422, "ilegivel"],
  ];
  for (const [transcrever, status, codigo] of casos) {
    const r = await extrairRedacaoDaAula(ANA, "aula-1", deps({ transcrever }));
    assert.equal(r.status, status);
    assert.equal(r.corpo.erro, codigo);
    // A mensagem não vaza detalhe interno do erro.
    assert.doesNotMatch(r.corpo.mensagem, /rede/);
  }
});
