// Caderno da aula (V18, docs/plano-caderno.md). Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { aplicarEventoCaderno, estadoCadernoInicial, folhaEmFoco, reconstruirCaderno, reduzirCaderno } =
  await import("../../src/quadro/caderno.ts");
const { aplicarEvento, estadoInicial, validarEvento, ILUSTRACAO, MAX_PAGINAS } = await import("../../src/quadro/estado.ts");

const texto = (id, area, t = id) => ({ id, tipo: "texto", conteudo: { texto: t }, ...(area ? { area } : {}) });
const titulo = (id, t = id) => ({ id, tipo: "titulo", conteudo: { texto: t } });
const desenhar = (...elementos) => ({ v: 1, tipo: "desenhar", elementos });
const ids = (f) => f.elementos.map((x) => x.elemento.id);
const paginas = (c) => c.folhas.map(ids);
const rodar = (...eventos) => eventos.reduce(reduzirCaderno, estadoCadernoInicial());
const silenciar = (t) => t.mock.method(console, "warn", () => {});

test("colisão de área entre ids novos abre outra folha e preserva o desenho anterior", () => {
  const c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  assert.deepEqual(paginas(c), [["a"], ["b"]]);
  assert.equal(c.atual, 1);
  assert.equal(c.folhas[0].elementos[0].elemento.conteudo.texto, "a"); // a folha 1 ficou intacta
});

test("falta de espaço abre outra folha; soma não descarta folhas", () => {
  let c = rodar(desenhar(titulo("t")));
  for (let i = 0; i < 10; i++) c = reduzirCaderno(c, desenhar(texto(`e${i}`)));
  const todos = c.folhas.flatMap(ids);
  assert.deepEqual(todos, ["t", ...Array.from({ length: 10 }, (_, i) => `e${i}`)]);
  assert.ok(c.folhas.length >= 2);
  assert.ok(c.folhas.every((f) => f.elementos.filter((e) => e.area).length <= 6));
  assert.equal(c.atual, c.folhas.length - 1);
});

test("título novo com outro id vai para folha nova (topo ocupado)", () => {
  const c = rodar(desenhar(titulo("t1"), texto("a")), desenhar(titulo("t2"), texto("b")));
  assert.deepEqual(paginas(c), [["t1", "a"], ["t2", "b"]]);
});

test("mesmo id corrige no lugar, na folha onde está, sem abrir folha", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, desenhar(texto("a", "esquerda", "a corrigido")));
  assert.equal(c.folhas.length, 2);
  assert.equal(c.folhas[0].elementos[0].elemento.conteudo.texto, "a corrigido");
  assert.equal(c.folhas[0].elementos[0].area, "esquerda");
  assert.equal(c.atual, 0); // o foco vai para a folha corrigida
});

test("correção que pede área ocupada mantém a área antiga e não apaga vizinho", () => {
  let c = rodar(desenhar(texto("a", "sup_esq"), texto("b", "sup_centro")));
  c = reduzirCaderno(c, desenhar(texto("a", "sup_centro", "novo")));
  assert.deepEqual(paginas(c), [["a", "b"]]);
  assert.equal(c.folhas[0].elementos.find((e) => e.elemento.id === "a").area, "sup_esq");
});

test("limpar_quadro abre folha limpa sem apagar; limpar folha vazia não cria outra", () => {
  const c = rodar(desenhar(texto("a")), { v: 1, tipo: "limpar_quadro" }, { v: 1, tipo: "limpar_quadro" }, desenhar(texto("b")));
  assert.deepEqual(paginas(c), [["a"], ["b"]]);
});

test("focar_pagina muda o foco (1-based); folha inexistente ou número inválido é ignorado", (t) => {
  silenciar(t);
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, { v: 1, tipo: "focar_pagina", pagina: 1 });
  assert.equal(c.atual, 0);
  assert.deepEqual(ids(folhaEmFoco(c)), ["a"]);
  for (const pagina of [9, 0, -1, 1.5, "2", 1e9]) assert.equal(reduzirCaderno(c, { v: 1, tipo: "focar_pagina", pagina }).atual, 0);
  assert.equal(validarEvento({ tipo: "focar_pagina" }), null);
});

test("id novo vai para a última folha mesmo com folha antiga em foco, e o foco vai junto", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")), { v: 1, tipo: "focar_pagina", pagina: 1 });
  c = reduzirCaderno(c, desenhar(texto("c", "direita"))); // caberia na folha 1, mas desenho novo é na última
  assert.deepEqual(paginas(c), [["a"], ["b", "c"]]);
  assert.equal(c.atual, 1);
});

test("correção de id conhecido em folha antiga fica no lugar, sem apagar vizinho nem abrir folha", () => {
  let c = rodar(desenhar(texto("a", "sup_esq"), texto("v", "sup_centro")), desenhar(texto("b", "sup_esq")));
  c = reduzirCaderno(c, desenhar(texto("a", "sup_centro", "a2"))); // pede a área do vizinho
  assert.deepEqual(paginas(c), [["a", "v"], ["b"]]);
  assert.equal(c.folhas[0].elementos[0].elemento.conteudo.texto, "a2");
  assert.equal(c.folhas[0].elementos[0].area, "sup_esq");
});

test("limpar_quadro com folha antiga em foco vai para o fim", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")), { v: 1, tipo: "focar_pagina", pagina: 1 });
  c = reduzirCaderno(c, { v: 1, tipo: "limpar_quadro" });
  assert.deepEqual(paginas(c), [["a"], ["b"], []]);
  assert.equal(c.atual, 2);
  // última já vazia: só foca nela, não empilha folha vazia
  c = reduzirCaderno(reduzirCaderno(c, { v: 1, tipo: "focar_pagina", pagina: 1 }), { v: 1, tipo: "limpar_quadro" });
  assert.equal(c.folhas.length, 3);
  assert.equal(c.atual, 2);
});

test("destaque e seta vão para a folha do alvo e levam o foco para lá", () => {
  let c = rodar(desenhar(texto("a", "esquerda"), texto("x", "centro")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, { v: 1, tipo: "destacar", id: "a" });
  assert.equal(c.atual, 0);
  assert.deepEqual(paginas(c), [["a", "x", "destaque-a"], ["b"]]);
  c = reduzirCaderno(c, desenhar({ id: "s", tipo: "seta", conteudo: { de: "a", para: "b" } })); // folhas diferentes
  assert.deepEqual(paginas(c), [["a", "x", "destaque-a"], ["b"]]);
  c = reduzirCaderno(c, desenhar({ id: "s2", tipo: "seta", conteudo: { de: "a", para: "x" } }));
  assert.deepEqual(paginas(c)[0], ["a", "x", "destaque-a", "s2"]);
});

test("remover tira de qualquer folha sem renumerar", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, { v: 1, tipo: "remover", ids: ["a"] });
  assert.deepEqual(paginas(c), [[], ["b"]]);
});

test("seq repetido é ignorado no caderno", () => {
  const c = rodar({ ...desenhar(texto("a")), seq: 3 }, { ...desenhar(texto("b")), seq: 3 }, { v: 1, tipo: "limpar_quadro", seq: 2 });
  assert.deepEqual(paginas(c), [["a"]]);
});

test("foto de uma folha troca só ela e preserva todas as outras, inclusive as posteriores", () => {
  let c = rodar(
    { ...desenhar(texto("a", "esquerda")), seq: 1 },
    { ...desenhar(texto("b", "inf_esq")), seq: 2 },
    { ...desenhar(texto("c", "inf_esq")), seq: 3 },
  );
  assert.deepEqual(paginas(c), [["a"], ["b"], ["c"]]);
  c = reduzirCaderno(c, { v: 1, tipo: "estado_completo", seq: 1, pagina: 2, elementos: [texto("b2"), texto("b3")] });
  assert.deepEqual(paginas(c), [["a"], ["b2", "b3"], ["c"]]);
  assert.equal(c.atual, 1);
  c = reduzirCaderno(c, { ...desenhar(texto("d")), seq: 2 }); // desenho novo: última folha
  assert.deepEqual(paginas(c), [["a"], ["b2", "b3"], ["c", "d"]]);
  assert.equal(c.atual, 2);
});

test("foto nunca abre folha nem apaga vizinho: o que não cabe é descartado", () => {
  const c = rodar(desenhar(texto("x")), { v: 1, tipo: "estado_completo", pagina: 1, elementos: [texto("a", "esquerda"), texto("b", "inf_esq"), texto("d", "direita")] });
  assert.deepEqual(paginas(c), [["a", "d"]]);
});

test("foto manda no id: o mesmo id some das outras folhas", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, { v: 1, tipo: "estado_completo", pagina: 1, elementos: [texto("a"), texto("b")] });
  assert.deepEqual(paginas(c), [["a", "b"], []]);
});

test("foto dividida: estado_completo + desenhar {pagina} da folha antiga não abrem folha extra", () => {
  let c = rodar(
    { ...desenhar(titulo("t1"), texto("a"), texto("b"), texto("c")), seq: 1 },
    { ...desenhar(titulo("t2"), texto("z")), seq: 2 },
  );
  assert.equal(c.folhas.length, 2);
  // o agente mostra a folha 1 de novo, em pacotes (seq igual ao último: reposição entra assim mesmo)
  c = reduzirCaderno(c, { v: 1, tipo: "estado_completo", seq: 2, pagina: 1, elementos: [titulo("t1"), texto("a")] });
  c = reduzirCaderno(c, { ...desenhar(texto("b"), texto("c")), seq: 2, pagina: 1 });
  c = reduzirCaderno(c, { ...desenhar(texto("c"), texto("e"), texto("f"), texto("g"), texto("h")), seq: 2, pagina: 1 });
  assert.deepEqual(paginas(c), [["t1", "a", "b", "c", "e", "f"], ["t2", "z"]]); // "g" e "h" não cabem: descartados
  assert.equal(c.atual, 0);
  // depois da reposição, desenho novo volta para a última folha
  c = reduzirCaderno(c, { ...desenhar(texto("y")), seq: 3 });
  assert.deepEqual(paginas(c)[1], ["t2", "z", "y"]);
  assert.equal(c.atual, 1);
});

test("depois de reconectar, o agente mostra uma folha antiga pela foto dela e a última continua lá", () => {
  // quadro reconectou: só recebeu a foto da folha 3 (a atual)
  let c = rodar({ v: 1, tipo: "estado_completo", seq: 9, pagina: 3, elementos: [titulo("t3"), texto("c")] });
  assert.deepEqual(paginas(c), [[], [], ["t3", "c"]]);
  // aluno pede a folha 1: o agente manda a foto dela (e o foco)
  c = reduzirCaderno(c, { v: 1, tipo: "estado_completo", seq: 9, pagina: 1, elementos: [titulo("t1"), texto("a")] });
  c = reduzirCaderno(c, { v: 1, tipo: "focar_pagina", seq: 10, pagina: 1 });
  assert.deepEqual(paginas(c), [["t1", "a"], [], ["t3", "c"]]);
  assert.equal(c.atual, 0);
  assert.deepEqual(ids(folhaEmFoco(c)), ["t1", "a"]);
  c = reduzirCaderno(c, { v: 1, tipo: "desenhar", seq: 11, elementos: [texto("d")] });
  assert.deepEqual(paginas(c)[2], ["t3", "c", "d"]);
  assert.equal(c.atual, 2);
});

test("pagina enorme não aloca: validarEvento recusa acima do teto e o caderno não passa dele", (t) => {
  silenciar(t);
  for (const tipo of ["estado_completo", "desenhar", "focar_pagina"]) {
    assert.equal(validarEvento({ tipo, pagina: 1e9, elementos: [texto("a")] }), null, tipo);
    assert.equal(validarEvento({ tipo, pagina: MAX_PAGINAS + 1, elementos: [] }), null, tipo);
    assert.equal(validarEvento({ tipo, pagina: "3", elementos: [] }), null, tipo);
  }
  assert.equal(validarEvento({ tipo: "estado_completo", pagina: MAX_PAGINAS, elementos: [] }).pagina, MAX_PAGINAS);
  assert.equal("pagina" in validarEvento({ tipo: "desenhar", pagina: null, elementos: [] }), false);
  const c0 = estadoCadernoInicial();
  assert.equal(reduzirCaderno(c0, { tipo: "estado_completo", pagina: 1e9, elementos: [texto("a")] }), c0);
  // chamada direta (sem validar) também não aloca
  assert.equal(aplicarEventoCaderno(c0, { tipo: "estado_completo", pagina: 1e9, elementos: [] }), c0);
  assert.equal(aplicarEventoCaderno(c0, { tipo: "desenhar", pagina: 1e9, elementos: [texto("a")] }), c0);
  // muitas folhas pela colisão: para no teto e descarta, sem apagar
  let c = c0;
  for (let i = 0; i < MAX_PAGINAS + 20; i++) c = aplicarEventoCaderno(c, desenhar(titulo(`t${i}`)));
  assert.equal(c.folhas.length, MAX_PAGINAS);
  assert.deepEqual(ids(c.folhas[0]), ["t0"]);
});

test("quadro que entra tarde: estado_completo pagina 3 cria a folha 3 em foco, sem inventar histórico", () => {
  const c = rodar({ v: 1, tipo: "estado_completo", pagina: 3, elementos: [texto("z")], roteiro: { passos: ["x"], atual: 0 } });
  assert.equal(c.folhas.length, 3);
  assert.equal(c.atual, 2);
  assert.deepEqual(ids(folhaEmFoco(c)), ["z"]);
  assert.deepEqual(folhaEmFoco(c).roteiro, { passos: ["x"], atual: 0 });
});

test("cliente antigo: estado_completo sem pagina é a folha 1 (como no agente) e não corta as outras", () => {
  let c = rodar(desenhar(texto("velho")));
  c = reduzirCaderno(c, { v: 1, tipo: "estado_completo", elementos: [texto("a"), texto("b")] });
  assert.deepEqual(paginas(c), [["a", "b"]]);
  c = rodar(desenhar(texto("x", "esquerda")), desenhar(texto("y", "inf_esq")), { v: 1, tipo: "estado_completo", elementos: [texto("a")] });
  assert.deepEqual(paginas(c), [["a"], ["y"]]);
  assert.equal("pagina" in validarEvento({ tipo: "estado_completo", elementos: [] }), false);
  // o redutor de folha única (desenho-slide, clientes antigos) continua igual e ignora focar_pagina
  const unica = aplicarEvento(aplicarEvento(estadoInicial(), desenhar(texto("a"))), { v: 1, tipo: "focar_pagina", pagina: 1 });
  assert.deepEqual(ids(unica), ["a"]);
});

test("preferências e roteiro valem para todas as folhas (como no agente)", () => {
  let c = rodar(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")));
  c = reduzirCaderno(c, { v: 1, tipo: "preferencias", preferencias: { texto_ampliado: true } });
  assert.ok(c.folhas.every((f) => f.preferencias.texto_ampliado));
  c = reduzirCaderno(c, { v: 1, tipo: "roteiro", passos: ["p"], atual: 0 });
  assert.ok(c.folhas.every((f) => f.roteiro?.passos[0] === "p"));
  c = reduzirCaderno(c, { v: 1, tipo: "limpar_quadro" });
  assert.deepEqual(folhaEmFoco(c).roteiro, { passos: ["p"], atual: 0 }); // folha nova herda
});

test("reconstruirCaderno: mesma ordem dá as mesmas folhas, ignora lixo e seq, sem folhas vazias", () => {
  const eventos = [
    { v: 1, tipo: "desenhar", seq: 5, elementos: [titulo("t1"), texto("a")] },
    "lixo",
    { tipo: "explodir" },
    null,
    { v: 1, tipo: "limpar_quadro", seq: 6 },
    { v: 1, tipo: "limpar_quadro", seq: 7 },
    { v: 1, tipo: "desenhar", seq: 0, elementos: [titulo("t2")] }, // agente reiniciou a contagem
    { v: 1, tipo: "desenhar", seq: 1, elementos: [texto("b", "esquerda"), texto("c", "inf_esq")] },
    { v: 1, tipo: "focar_pagina", pagina: 1 },
    { v: 1, tipo: "destacar", id: "a" },
  ];
  const folhas = reconstruirCaderno(eventos);
  assert.deepEqual(folhas.map(ids), [["t1", "a", "destaque-a"], ["t2", "b"], ["c"]]);
  assert.deepEqual(reconstruirCaderno(eventos).map(ids), folhas.map(ids));
  // folha pronta para o Quadro: mesma forma do EstadoQuadro
  for (const f of folhas) assert.deepEqual(Object.keys(f).sort(), Object.keys(estadoInicial()).sort());
  assert.deepEqual(reconstruirCaderno([]), []);
  assert.deepEqual(reconstruirCaderno("não é lista"), []);
});

test("reconstrução é idempotente com evento duplicado na persistência", () => {
  const ev = [desenhar(texto("a")), desenhar(texto("a")), { v: 1, tipo: "limpar_quadro" }, { v: 1, tipo: "limpar_quadro" }, desenhar(texto("b"))];
  assert.deepEqual(reconstruirCaderno(ev).map(ids), [["a"], ["b"]]);
});

// ---------- Ilustração ----------
const ilustracao = (conteudo, extra = {}) => ({ id: "i", tipo: "ilustracao", conteudo, ...extra });

test("ilustração válida passa remontada, com coordenadas cortadas em 0..100", () => {
  const ev = validarEvento(desenhar(ilustracao({
    descricao: "  sol\nnascendo  ",
    formas: [
      { tipo: "linha", pontos: [[-5, 10], [50, 200], [30, 30]], cor: "azul", style: "fill:red" },
      { tipo: "rotulo", x: 50, y: 50, texto: "sol", onclick: "alert(1)" },
    ],
    html: "<script>alert(1)</script>",
  }, { area: "esquerda", estilo: "x" })));
  const el = ev.elementos[0];
  assert.deepEqual(el, {
    id: "i", tipo: "ilustracao", area: "esquerda",
    conteudo: {
      descricao: "sol nascendo",
      formas: [
        { tipo: "linha", pontos: [[0, 10], [50, 100], [30, 30]], cor: "azul" },
        { tipo: "rotulo", x: 50, y: 50, texto: "sol" },
      ],
    },
  });
});

test("ilustração fora do catálogo é descartada ou limpa, nunca desenhada como veio", () => {
  const um = (conteudo) => validarEvento(desenhar(ilustracao(conteudo))).elementos;
  assert.deepEqual(um({ descricao: "x", formas: [] }), []);
  assert.deepEqual(um({ descricao: "x" }), []);
  assert.deepEqual(um({ formas: [{ tipo: "path", d: "M0 0 L100 100" }, { tipo: "imagem", src: "https://x" }] }), []);
  assert.deepEqual(um({ formas: [{ tipo: "linha", pontos: [[1, 1]] }] }), []); // linha precisa de 2 pontos
  assert.deepEqual(um({ formas: [{ tipo: "linha", pontos: [[0, 0], ["1", 2], [NaN, 3], [Infinity, 1]] }] }), []);
  assert.deepEqual(um({ formas: [{ tipo: "rotulo", x: 1, y: 1, texto: "   " }] }), []);
  // cor fora da paleta cai na tinta padrão (sem cor)
  const [cor] = um({ formas: [{ tipo: "linha", pontos: [[0, 0], [1, 1]], cor: "url(#x)" }] });
  assert.equal("cor" in cor.conteudo.formas[0], false);
  assert.equal(cor.conteudo.descricao, "");
});

test("ilustração respeita os limites de formas, pontos e textos", () => {
  const formas = Array.from({ length: ILUSTRACAO.maxFormas + 10 }, () => ({
    tipo: "linha", pontos: Array.from({ length: ILUSTRACAO.maxPontos + 10 }, (_, k) => [k % 100, k % 100]),
  }));
  formas.push({ tipo: "rotulo", x: 1, y: 1, texto: "y".repeat(80) });
  const [el] = validarEvento(desenhar(ilustracao({ descricao: "d".repeat(300), formas }))).elementos;
  assert.equal(el.conteudo.formas.length, ILUSTRACAO.maxFormas);
  assert.ok(el.conteudo.formas.every((f) => f.pontos.length === ILUSTRACAO.maxPontos));
  assert.equal(el.conteudo.descricao.length, ILUSTRACAO.maxDescricao);
  const [r] = validarEvento(desenhar(ilustracao({ formas: [{ tipo: "rotulo", x: 1, y: 1, texto: "y".repeat(80) }] }))).elementos;
  assert.equal(r.conteudo.formas[0].texto.length, ILUSTRACAO.maxTexto);
});

test("ilustração aceita caminho com curvas, círculo e preenchimento da paleta; o resto cai", () => {
  const formas = [
    { tipo: "caminho", d: "M10,10 C 20 0, 40 0, 50 10 Q 60 20 50 30 Z", preenchimento: "rosa", cor: "vermelho" },
    { tipo: "caminho", d: "M 1e3 5 L 0.25 -40" },
    { tipo: "caminho", d: "M0 0 L10 10\"/><script>alert(1)</script>" },
    { tipo: "caminho", d: "M0 0 A 5 5 0 0 1 10 10" },
    { tipo: "circulo", x: 50, y: 50, r: 20, preenchimento: "amarelo", cor: "roxo" },
    { tipo: "circulo", x: 50, y: 50, r: 0 },
    { tipo: "linha", pontos: [[0, 0], [10, 0], [10, 10]], fechada: true, preenchimento: "verde", estilo: "x" },
  ];
  const [el] = validarEvento(desenhar(ilustracao({ formas }))).elementos;
  assert.deepEqual(el.conteudo.formas, [
    { tipo: "caminho", d: "M 10 10 C 20 0 40 0 50 10 Q 60 20 50 30 Z", cor: "vermelho", preenchimento: "rosa" },
    { tipo: "caminho", d: "M 110 5 L 0.3 -10" },
    { tipo: "circulo", x: 50, y: 50, r: 20, preenchimento: "amarelo" },
    { tipo: "linha", pontos: [[0, 0], [10, 0], [10, 10]], fechada: true, preenchimento: "verde" },
  ]);
});

test("ilustração entra no caderno como qualquer desenho", () => {
  const c = aplicarEventoCaderno(estadoCadernoInicial(), validarEvento(desenhar(ilustracao({ formas: [{ tipo: "linha", pontos: [[0, 0], [9, 9]] }] }))));
  assert.deepEqual(paginas(c), [["i"]]);
  assert.equal(c.folhas[0].elementos[0].area, "sup_esq");
});

test("visão geral junta as folhas pedidas e qualquer outro evento volta ao normal", () => {
  let c = estadoCadernoInicial();
  for (const id of ["a", "b", "c"]) {
    c = aplicarEventoCaderno(c, validarEvento({ tipo: "desenhar", elementos: [{ id, tipo: "texto", area: "superior", conteudo: { texto: id } }] }));
    c = aplicarEventoCaderno(c, validarEvento({ tipo: "limpar_quadro" }));
  }
  c = aplicarEventoCaderno(c, validarEvento({ tipo: "visao_geral", de: 1, ate: 9 }));
  assert.deepEqual(c.geral, [0, c.folhas.length - 1]);
  assert.equal(validarEvento({ tipo: "visao_geral", de: 3, ate: 1 }), null);
  c = aplicarEventoCaderno(c, validarEvento({ tipo: "focar_pagina", pagina: 1 }));
  assert.equal(c.geral, null);
});
