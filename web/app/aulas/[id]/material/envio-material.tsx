"use client";

import { useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import type { Questao } from "@/src/material/regras";

// V17 · Envio da prova/lista. Os mesmos limites da rota (src/material/regras.ts), repetidos
// aqui só para avisar antes de subir o arquivo; quem decide é o servidor.
const ACEITOS = "application/pdf,image/png,image/jpeg,image/webp";
const LIMITE_BYTES = 10 * 1024 * 1024;

type Estado =
  | { fase: "ocioso" }
  | { fase: "lendo" }
  | { fase: "pronto"; titulo: string; questoes: Questao[]; entregue: boolean }
  | { fase: "erro"; mensagem: string };

export function EnvioMaterial({ aulaId }: { aulaId: string }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [estado, setEstado] = useState<Estado>({ fase: "ocioso" });
  const lendo = estado.fase === "lendo";

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arquivo) return setEstado({ fase: "erro", mensagem: "Escolha o PDF ou a foto da prova primeiro." });
    if (arquivo.size > LIMITE_BYTES) {
      return setEstado({ fase: "erro", mensagem: "O arquivo passa de 10 MB. Mande uma foto menor ou só as páginas das questões." });
    }
    setEstado({ fase: "lendo" });
    try {
      const corpo = new FormData();
      corpo.append("arquivo", arquivo);
      const resp = await fetch(`/api/aulas/${encodeURIComponent(aulaId)}/material`, { method: "POST", body: corpo });
      const dados = (await resp.json().catch(() => null)) as
        | { ok?: boolean; titulo?: string; questoes?: Questao[]; entregue?: boolean; mensagem?: string }
        | null;
      if (!resp.ok || !dados?.ok) {
        return setEstado({ fase: "erro", mensagem: dados?.mensagem ?? "Não consegui ler a prova agora. Tente de novo." });
      }
      setEstado({ fase: "pronto", titulo: dados.titulo ?? "Material", questoes: dados.questoes ?? [], entregue: Boolean(dados.entregue) });
    } catch {
      setEstado({ fase: "erro", mensagem: "Sem conexão com o servidor. Confira a internet e tente de novo." });
    }
  };

  return (
    <>
      <form onSubmit={enviar} className="cartao flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-2">
          <span className="titulo-secao">Arquivo da prova ou da lista</span>
          <input
            ref={entrada}
            type="file"
            name="arquivo"
            accept={ACEITOS}
            disabled={lendo}
            onChange={(e) => {
              setArquivo(e.target.files?.[0] ?? null);
              if (estado.fase === "erro") setEstado({ fase: "ocioso" });
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm file:font-semibold"
          />
          <span className="text-xs text-muted-foreground">PDF ou foto (PNG, JPEG ou WEBP), até 10 MB. O arquivo não fica guardado: só o texto das questões.</span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={lendo || !arquivo}>
            {lendo ? "Lendo sua prova…" : "Enviar para o tutor"}
          </Button>
          {estado.fase === "pronto" ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setArquivo(null);
                setEstado({ fase: "ocioso" });
                if (entrada.current) entrada.current.value = "";
              }}
            >
              Mandar outra
            </Button>
          ) : null}
        </div>
        <p aria-live="polite" className="text-sm">
          {lendo ? <span className="text-muted-foreground">Lendo sua prova… isso leva alguns segundos.</span> : null}
          {estado.fase === "erro" ? <span role="alert" className="text-destructive">{estado.mensagem}</span> : null}
        </p>
      </form>

      {estado.fase === "pronto" ? (
        <section aria-label="Questões lidas" className="cartao flex flex-col gap-3 p-5">
          <div>
            <h2 className="titulo-secao">{estado.titulo}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {estado.questoes.length === 1 ? "Li 1 questão." : `Li ${estado.questoes.length} questões.`}{" "}
              {estado.entregue
                ? "O tutor já recebeu e vai perguntar por qual vocês começam."
                : "O tutor ainda não está na sala. Quando a chamada começar, mande de novo por aqui para ele receber."}
            </p>
          </div>
          <ol className="flex flex-col gap-2">
            {estado.questoes.map((q, i) => (
              <li key={`${q.numero}-${i}`} className="rounded-xl border border-border bg-background px-4 py-3 text-sm">
                <p className="whitespace-pre-line">
                  <span className="font-semibold">Questão {q.numero}.</span> {q.enunciado}
                </p>
                {q.alternativas?.length ? (
                  <ul className="mt-2 flex flex-col gap-1 text-muted-foreground">
                    {q.alternativas.map((a, j) => (
                      <li key={j}>{a}</li>
                    ))}
                  </ul>
                ) : null}
                {q.tem_figura ? <p className="mt-2 text-xs text-muted-foreground">Tem figura: o tutor pode pedir que você descreva.</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
