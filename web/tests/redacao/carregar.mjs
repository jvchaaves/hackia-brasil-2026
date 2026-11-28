// Resolve como o bundler do Next: `./x` sem extensão → `./x.ts` e `@/` → raiz de web/.
// `.ts` do projeto passa por `stripTypeScriptTypes` em modo transform, porque
// src/ia/tipos.ts usa parameter properties (não suportado no strip-only do Node).
// Importe este arquivo antes e carregue o código com `await import(...)`.
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

const RAIZ_WEB = new URL("../../", import.meta.url);
const SRC = new URL("src/", RAIZ_WEB).href;

registerHooks({
  resolve(especificador, contexto, proximo) {
    if (especificador.startsWith("@/")) {
      const alvo = new URL(especificador.slice(2), RAIZ_WEB).href;
      if (/\.[cm]?[jt]sx?$/.test(alvo)) return proximo(alvo, contexto);
      try {
        return proximo(`${alvo}.ts`, contexto);
      } catch {
        return proximo(`${alvo}/index.ts`, contexto);
      }
    }
    try {
      return proximo(especificador, contexto);
    } catch (erro) {
      if (especificador.startsWith(".") && !/\.[cm]?[jt]s$/.test(especificador)) return proximo(`${especificador}.ts`, contexto);
      throw erro;
    }
  },
  load(url, contexto, proximo) {
    if (url.startsWith(SRC) && url.endsWith(".ts")) {
      const codigo = readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: stripTypeScriptTypes(codigo, { mode: "transform" }), shortCircuit: true };
    }
    return proximo(url, contexto);
  },
});
