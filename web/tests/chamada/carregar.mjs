// Resolve imports relativos sem extensão (`./presenca`) para `.ts`, como o bundler do Next faz.
// Importe este arquivo antes e carregue o código com `await import(...)`.
import { registerHooks } from "node:module";

registerHooks({
  resolve(especificador, contexto, proximo) {
    try {
      return proximo(especificador, contexto);
    } catch (erro) {
      if (especificador.startsWith(".") && !/\.[cm]?[jt]s$/.test(especificador)) return proximo(`${especificador}.ts`, contexto);
      throw erro;
    }
  },
});
