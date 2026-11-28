// Lê de stdin uma lista de sequências de eventos e imprime, para cada uma, o estado do caderno web
// (web/src/quadro/caderno.ts) depois de CADA evento. Usado por tests/test_paridade_quadro.py.
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web");
await import(resolve(raiz, "tests/quadro/carregar.mjs"));
const { estadoCadernoInicial, reduzirCaderno } = await import(resolve(raiz, "src/quadro/caderno.ts"));

let entrada = "";
for await (const pedaco of process.stdin) entrada += pedaco;
console.warn = () => {};

const foto = (c) => ({
  foco: c.atual + 1,
  paginas: c.folhas.map((f) =>
    [...f.elementos].sort((a, b) => a.ordem - b.ordem).map((e) => [e.elemento.id, e.elemento.tipo, e.area]),
  ),
  roteiro: c.folhas[c.atual]?.roteiro ?? null,
});

const saida = JSON.parse(entrada).map((sequencia) => {
  let c = estadoCadernoInicial();
  return sequencia.map((ev) => ((c = reduzirCaderno(c, ev)), foto(c)));
});
process.stdout.write(JSON.stringify(saida));
