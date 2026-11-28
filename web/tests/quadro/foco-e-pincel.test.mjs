import "./carregar.mjs";
// Testes do refino M7: foco guiado, pincelada de espessura variável, tinta da seta e laço de destaque.
// Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
const { aplicarEvento, estadoInicial } = await import("../../src/quadro/estado.ts");
const {   aleatorio, idsEmFoco, lacoMao, pinceladaMao, setaMao, sublinhadoPincel, } = await import("../../src/quadro/rabisco.ts");

const PATH_VALIDO = /^M[-\d.]+,[-\d.]+( [MQCLZ][-\d., ]*)*( Z)?$/;
/** Todos os pares "x,y" do path (pontos e controles). */
const pares = (d) => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
const subpaths = (d) => d.split(/ (?=M)/);
const maxAbsY = (d) => Math.max(...pares(d).map(([, y]) => Math.abs(y)));
const reta = (n, comp = 100) => Array.from({ length: n }, (_, i) => [(comp * i) / (n - 1), 0]);

// ---------- idsEmFoco ----------
const no = (elemento, ordem, area = elemento.tipo === "seta" || elemento.tipo === "destaque" ? null : "sup_esq") =>
  ({ elemento, area, ordem });
const titulo = (id = "t") => ({ id, tipo: "titulo", conteudo: { texto: "Meiose" } });
const texto = (id) => ({ id, tipo: "texto", conteudo: { texto: id } });
const ordenado = (set) => [...set].sort();

test("foco: quadro vazio ou só com título não guia nada (nada atenua)", () => {
  assert.equal(idsEmFoco([]).size, 0);
  assert.equal(idsEmFoco([no(titulo(), 0, "topo")]).size, 0);
});

test("foco: o elemento mais recente pela ordem de chegada, não pela posição na lista", () => {
  const lista = [no(texto("b"), 5), no(texto("a"), 2), no(texto("c"), 3)];
  assert.deepEqual(ordenado(idsEmFoco(lista)), ["b"]);
});

test("foco: o título é âncora; título reescrito por último não rouba o foco", () => {
  const lista = [no(texto("a"), 1), no(texto("b"), 2), no(titulo(), 9, "topo")];
  assert.deepEqual(ordenado(idsEmFoco(lista)), ["b"]);
});

test("foco: destacar leva o foco ao alvo (e marca o próprio destaque)", () => {
  const lista = [no(texto("a"), 1), no(texto("b"), 2), no({ id: "destaque-a", tipo: "destaque", conteudo: { alvo: "a" } }, 3)];
  assert.deepEqual(ordenado(idsEmFoco(lista)), ["a", "destaque-a"]);
});

test("foco: seta leva o foco às duas pontas (e a seta ativa não atenua)", () => {
  const lista = [no(texto("a"), 1), no(texto("b"), 2), no(texto("c"), 3), no({ id: "s1", tipo: "seta", conteudo: { de: "a", para: "b" } }, 4)];
  assert.deepEqual(ordenado(idsEmFoco(lista)), ["a", "b", "s1"]);
});

test("foco segue o redutor de verdade: desenhar, destacar e desenhar de novo", () => {
  let e = aplicarEvento(estadoInicial(), { v: 1, tipo: "desenhar", elementos: [titulo(), texto("a"), texto("b")] });
  assert.deepEqual(ordenado(idsEmFoco(e.elementos)), ["b"]);
  e = aplicarEvento(e, { v: 1, tipo: "destacar", id: "a", estilo: "caixa" });
  assert.ok(idsEmFoco(e.elementos).has("a"));
  assert.ok(!idsEmFoco(e.elementos).has("b"));
  e = aplicarEvento(e, { v: 1, tipo: "desenhar", elementos: [texto("c")] });
  assert.deepEqual(ordenado(idsEmFoco(e.elementos)), ["c"]);
});

// ---------- pinceladaMao ----------
test("pincelada: contorno fechado, válido, sem NaN e determinístico pela semente", () => {
  const d = pinceladaMao(reta(12), 8, aleatorio("p"));
  assert.ok(!d.includes("NaN"), d);
  assert.match(d, PATH_VALIDO);
  assert.ok(d.endsWith(" Z"));
  assert.equal(d, pinceladaMao(reta(12), 8, aleatorio("p")));
  assert.notEqual(d, pinceladaMao(reta(12), 8, aleatorio("q")));
});

test("pincelada com menos de 2 pontos não desenha nada", () => {
  assert.equal(pinceladaMao([], 8, aleatorio("x")), "");
  assert.equal(pinceladaMao([[3, 3]], 8, aleatorio("x")), "");
});

test("pincelada 'fuso': fina nas pontas, cheia no meio, sem passar da largura", () => {
  const largura = 10;
  const d = pinceladaMao(reta(21), largura, aleatorio("fuso"));
  const ps = pares(d);
  const [, y0] = ps[0]; // primeiro ponto da borda (t = 0)
  assert.ok(Math.abs(y0) <= (largura / 2) * 0.12 * 1.1, `ponta grossa demais: ${y0}`);
  const max = maxAbsY(d);
  assert.ok(max >= largura * 0.35, `meio fino demais: ${max}`);
  assert.ok(max <= (largura / 2) * 1.2, `passou da largura: ${max}`);
});

test("pincelada 'ponta': cheia no começo e afina no fim (farpa da seta)", () => {
  const largura = 10;
  const d = pinceladaMao(reta(11), largura, aleatorio("farpa"), "ponta");
  const ps = pares(d);
  assert.ok(Math.abs(ps[0][1]) >= largura * 0.35, `começo fino demais: ${ps[0][1]}`);
  // o ponto da borda em t = 1 é o último ponto da primeira curva (antes do " L" que volta pela outra borda)
  const fimBorda = pares(d.split(" L")[0]).at(-1);
  assert.ok(Math.abs(fimBorda[1]) <= (largura / 2) * 0.12 * 1.1, `fim grosso demais: ${fimBorda[1]}`);
});

test("pincelada: a espessura acompanha a largura pedida", () => {
  const fino = maxAbsY(pinceladaMao(reta(15), 4, aleatorio("l")));
  const grosso = maxAbsY(pinceladaMao(reta(15), 12, aleatorio("l")));
  assert.ok(Math.abs(grosso / fino - 3) < 0.05, `${fino} → ${grosso}`);
});

test("sublinhado de pincel: fechado, válido e dentro da faixa horizontal", () => {
  const d = sublinhadoPincel(10, 190, 8, 7, aleatorio("sub"));
  assert.ok(!d.includes("NaN"));
  assert.match(d, PATH_VALIDO);
  assert.ok(d.endsWith(" Z"));
  for (const [x] of pares(d)) assert.ok(x >= 5 && x <= 195, `x fora: ${x}`);
});

// ---------- setaMao: tinta e peso ----------
test("seta: a tinta são três pinceladas fechadas (corpo + duas farpas), válidas e determinísticas", () => {
  const s = setaMao([0, 0], [200, 40], aleatorio("t"), 0.18, 1);
  const partes = subpaths(s.tinta);
  assert.equal(partes.length, 3);
  for (const p of partes) {
    assert.ok(!p.includes("NaN"), p);
    assert.match(p, PATH_VALIDO);
    assert.ok(p.endsWith(" Z"));
  }
  assert.equal(s.tinta, setaMao([0, 0], [200, 40], aleatorio("t"), 0.18, 1).tinta);
  // corpo e farpas passam exatamente pela ponta
  assert.match(s.corpo, / 200,40$/);
  assert.ok(s.ponta.includes(" 200,40 "));
});

test("seta: peso padrão é 5 e engrossa a tinta sem mexer na linha-guia", () => {
  const padrao = setaMao([0, 0], [200, 0], aleatorio("p"), 0, 1);
  const cinco = setaMao([0, 0], [200, 0], aleatorio("p"), 0, 1, 5);
  assert.deepEqual(padrao, cinco);
  const fina = setaMao([0, 0], [200, 0], aleatorio("p"), 0, 1, 3);
  const grossa = setaMao([0, 0], [200, 0], aleatorio("p"), 0, 1, 9);
  assert.equal(fina.corpo, grossa.corpo);
  assert.equal(fina.ponta, grossa.ponta);
  // corpo reto (curvatura 0) sobre y = 0: a espessura do corpo é |y| da primeira pincelada
  const corpoFino = maxAbsY(subpaths(fina.tinta)[0]);
  const corpoGrosso = maxAbsY(subpaths(grossa.tinta)[0]);
  // ~3× (os paths arredondam a 0,1 px, por isso a folga)
  assert.ok(Math.abs(corpoGrosso / corpoFino - 3) < 0.15, `${corpoFino} → ${corpoGrosso}`);
  assert.ok(corpoGrosso <= 9 / 2 * 1.2);
});

test("seta de comprimento zero não vira NaN na tinta", () => {
  const s = setaMao([5, 5], [5, 5], aleatorio("z"));
  assert.ok(!s.tinta.includes("NaN") && !s.corpo.includes("NaN") && !s.ponta.includes("NaN"));
});

// ---------- lacoMao (destaque "circulo") ----------
test("laço: cabe na elipse pedida (não invade a área segura) e não tem NaN", () => {
  for (const sem of ["a", "b", "c", "d", "e"]) {
    const d = lacoMao(200, 120, 190, 110, aleatorio(sem));
    assert.ok(!d.includes("NaN"));
    assert.match(d, PATH_VALIDO);
    for (const [x, y] of pares(d)) {
      const raio = Math.hypot((x - 200) / 190, (y - 120) / 110);
      assert.ok(raio <= 1.01, `${sem}: (${x}, ${y}) fora do laço: ${raio}`);
    }
  }
});

test("laço: fecha por cima do começo e só a ponta escapa (sem cauda paralela)", () => {
  const cx = 200, cy = 240, rx = 185, ry = 235, n = 40, voltas = 1.1;
  const d = lacoMao(cx, cy, rx, ry, aleatorio("g1"), voltas);
  // pontos da curva (sem os controles): "M p0 C c1 c2 p1 C …" → pares 0, 3, 6, …
  const amostras = pares(d).filter((_, i) => i % 3 === 0);
  assert.equal(amostras.length, n + 1);
  const raio = ([x, y]) => Math.hypot((x - cx) / rx, (y - cy) / ry);
  // ponto da 1ª passada no mesmo ângulo da amostra i da 2ª (i − n/voltas), interpolado entre amostras vizinhas
  const mesmoAngulo = (i) => {
    const j = i - n / voltas, k = Math.floor(j), f = j - k;
    const [a, b] = [amostras[k], amostras[k + 1]];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const px = (dr) => dr * Math.min(rx, ry);
  // logo depois de fechar a volta, a 2ª passada ainda está sobre a 1ª (o elipseMao abria ~5 px aqui)
  const fecho = px(raio(amostras[37]) - raio(mesmoAngulo(37)));
  assert.ok(Math.abs(fecho) <= 2, `cauda paralela: ${fecho} px`);
  // e só a ponta escapa para fora, até ~8 px
  const fuga = px(raio(amostras[n]) - raio(mesmoAngulo(n)));
  assert.ok(fuga >= 4 && fuga <= 9.5, `fuga da ponta: ${fuga} px`);
});
