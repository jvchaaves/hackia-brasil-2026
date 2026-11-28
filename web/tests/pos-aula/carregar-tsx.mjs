// Carrega .ts/.tsx do web/ no `node --test`: resolve `@/` e imports sem extensão como o Next,
// e transpila com o TypeScript do projeto (JSX react-jsx). Importe antes e use `await import(...)`.
import { registerHooks } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import ts from "typescript";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const EXTENSOES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function arquivo(base) {
  for (const ext of EXTENSOES) {
    const p = base + ext;
    if (existsSync(p) && statSync(p).isFile()) return pathToFileURL(p).href;
  }
  return null;
}

registerHooks({
  resolve(especificador, contexto, proximo) {
    if (especificador.startsWith("@/")) {
      const url = arquivo(path.join(WEB, especificador.slice(2)));
      if (url) return { url, shortCircuit: true };
    }
    if (especificador.startsWith(".") && contexto.parentURL?.startsWith("file:")) {
      const url = arquivo(path.resolve(path.dirname(fileURLToPath(contexto.parentURL)), especificador));
      if (url && /\.tsx?$/.test(url)) return { url, shortCircuit: true };
    }
    try {
      return proximo(especificador, contexto);
    } catch (erro) {
      // Pacote CJS sem "exports" (ex.: `next/server`): o bundler acha o `.js`, o ESM do Node não.
      if (!especificador.startsWith(".") && !/\.[cm]?js$/.test(especificador)) return proximo(`${especificador}.js`, contexto);
      throw erro;
    }
  },
  load(url, contexto, proximo) {
    if (/\.tsx?$/.test(url) && !url.includes("/node_modules/")) {
      const fonte = readFileSync(fileURLToPath(url), "utf8");
      const { outputText } = ts.transpileModule(fonte, {
        fileName: fileURLToPath(url),
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      return { format: "module", source: outputText, shortCircuit: true };
    }
    return proximo(url, contexto);
  },
});
