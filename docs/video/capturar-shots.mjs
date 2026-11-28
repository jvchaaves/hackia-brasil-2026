// T09 · Captura automática dos shots de SITE do vídeo de reserva (docs/VIDEO-ROTEIRO.md).
// Tira um PNG 1920×1080 de cada tela, com o cookie da Ana. Serve para conferir o estado
// antes de gravar e como plano C (slides estáticos), não substitui a gravação.
//
// Sem dependência nova: usa o Chromium que o Playwright já baixou em ~/.cache/ms-playwright
// (ou CHROME=/caminho/do/chrome) e fala com ele pelo protocolo DevTools (WebSocket nativo do Node 22).
//
//   node docs/video/capturar-shots.mjs                       # site local (npm run dev)
//   BASE=https://tutor-digital-hackia.vercel.app node docs/video/capturar-shots.mjs
//
// Saída: docs/video/shots/NN-nome.png
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3000";
// Depois do cookie assinado (sessao.ts), o valor precisa ser `id.hmac`. Passe o valor
// pronto em ALUNO_COOKIE (gerado com a service role); sem ele cai no id cru (só funciona
// em ambiente sem segredo configurado).
const ANA = process.env.ALUNO_COOKIE ?? "30000000-0000-4000-8000-000000000001";
const AULA = "90000000-0000-4000-8000-000000000001";
// Portal do professor (T41): cookie `professor_id` também assinado. Sem PROFESSOR_COOKIE,
// as telas 08 a 10 saem como a tela de login do professor.
const PROFESSOR = process.env.PROFESSOR_COOKIE ?? "";
const TURMA = "20000000-0000-4000-8000-000000000001";
const SAIDA = join(import.meta.dirname, "shots");

function acharChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const raiz = join(homedir(), ".cache/ms-playwright");
  const dirs = existsSync(raiz) ? readdirSync(raiz).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of dirs) {
    for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]) {
      const p = join(raiz, d, sub);
      if (existsSync(p)) return p;
    }
  }
  throw new Error("Chromium não encontrado. Defina CHROME=/caminho/do/chrome.");
}

// Recorte de uma seção da página (o site restaura a rolagem, então em vez de rolar
// fotografa a área da seção direto, além da janela).
const secao = (id) =>
  `(() => { const r = document.getElementById(${JSON.stringify(id)})?.getBoundingClientRect(); return r ? JSON.stringify({ x: 0, y: r.top + scrollY - 24, width: innerWidth, height: Math.min(r.height + 48, 1400), scale: 1 }) : ""; })()`;

// [arquivo, rota, espera em ms, seção opcional para recortar]
const SHOTS = [
  ["01-entrar", "/entrar", 2500],
  ["02-aula-topo", `/aulas/${AULA}`, 1500],
  ["03-aula-slides", `/aulas/${AULA}`, 0, secao("slides")],
  ["04-marcar", "/marcar", 3000],
  ["05-minhas-aulas", "/minhas-aulas", 3000],
  ["06-quadro-meiose", "/quadro/teste?limpo=1&exemplo=0", 8000],
  ["07-progresso", "/progresso", 3000],
  ["08-professor", "/professor", 3000],
  ["09-professor-registrar", `/professor?turma=${TURMA}&registrar=1`, 3000],
  ["10-professor-painel", `/professor/painel?turma=${TURMA}`, 4000],
];

const chrome = spawn(
  acharChrome(),
  ["--headless=new", "--remote-debugging-port=9334", "--hide-scrollbars", `--user-data-dir=${mkdtempSync(join(tmpdir(), "shots-"))}`, "about:blank"],
  { stdio: "ignore" },
);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let alvos;
  for (let i = 0; i < 20 && !alvos; i++) {
    await esperar(300);
    alvos = await fetch("http://127.0.0.1:9334/json").then((r) => r.json()).catch(() => null);
  }
  const ws = new WebSocket(alvos.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const pend = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result ?? d); pend.delete(d.id); }
  };
  const cmd = (method, params = {}) => new Promise((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });

  await cmd("Network.enable");
  await cmd("Network.setCookie", { name: "aluno_id", value: ANA, url: BASE });
  if (PROFESSOR) await cmd("Network.setCookie", { name: "professor_id", value: PROFESSOR, url: BASE });
  await cmd("Page.enable");
  // 1536×864 a 1,25 = 1920×1080 com zoom de 125% (o mesmo da gravação).
  await cmd("Emulation.setDeviceMetricsOverride", { width: 1536, height: 864, deviceScaleFactor: 1.25, mobile: false });

  mkdirSync(SAIDA, { recursive: true });
  let rotaAtual = "";
  for (const [nome, rota, espera, js] of SHOTS) {
    // Mesma rota do shot anterior: só recorta outra seção, sem recarregar.
    if (rota !== rotaAtual) {
      await cmd("Page.navigate", { url: BASE + rota });
      rotaAtual = rota;
      // Espera o streaming do servidor terminar (somem os "Carregando…"/"Buscando…").
      for (let t = 0; t < 30; t++) {
        await esperar(500);
        const r = await cmd("Runtime.evaluate", {
          expression: `document.readyState === "complete" && !/Carregando|Buscando|Verificando/.test(document.body.innerText)`,
          returnByValue: true,
        });
        if (r.result?.value) break;
      }
      await esperar(espera);
    }
    let clip;
    if (js) {
      const r = await cmd("Runtime.evaluate", { expression: js, returnByValue: true });
      if (r.result?.value) clip = JSON.parse(r.result.value);
    }
    const shot = await cmd("Page.captureScreenshot", { format: "png", ...(clip ? { clip, captureBeyondViewport: true } : {}) });
    if (!shot.data) { console.error(`✗ ${nome}: ${JSON.stringify(shot)}`); continue; }
    writeFileSync(join(SAIDA, `${nome}.png`), Buffer.from(shot.data, "base64"));
    console.log(`✓ ${nome}.png  ←  ${rota}`);
  }
  ws.close();
} finally {
  chrome.kill();
}
