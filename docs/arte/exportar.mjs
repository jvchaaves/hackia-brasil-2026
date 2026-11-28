// Exporta docs/arte/capa.html para PNG (T53). Precisa do Playwright com Chromium:
//   npx -y playwright@1.58 install chromium && node docs/arte/exportar.mjs
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

const aqui = (nome) => fileURLToPath(new URL(nome, import.meta.url));
const navegador = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 });
await pagina.goto(`file://${aqui("capa.html")}`, { waitUntil: "networkidle" });
await pagina.evaluate(() => document.fonts.ready);
await pagina.screenshot({ path: aqui("sapio-capa.png") });
await navegador.close();
console.log("docs/arte/sapio-capa.png");
