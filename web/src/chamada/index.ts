import type { PresencaNaChamada } from "./presenca";
import { PresencaRecall } from "./recall";
import { PresencaSimulada } from "./simulada";

export * from "./presenca";

export function tipoDePresenca(env: Record<string, string | undefined> = process.env): "recall" | "simulada" {
  if (env.PRESENCA === "recall" || env.PRESENCA === "simulada") return env.PRESENCA;
  return env.RECALL_API_KEY ? "recall" : "simulada";
}

export function presenca(env: Record<string, string | undefined> = process.env): PresencaNaChamada {
  if (tipoDePresenca(env) === "simulada") return new PresencaSimulada();
  return new PresencaRecall({
    chave: env.RECALL_API_KEY ?? "",
    urlPublica: env.URL_PUBLICA ?? "",
    nome: env.TUTOR_NOME || "Tutor",
  });
}
