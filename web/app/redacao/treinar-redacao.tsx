"use client";

// Formulário "Treinar redação": tema + texto colado OU foto da redação,
// indicador de progresso (~2 min), resultado por competência (0–200 cada,
// total 0–1000), feedback geral, referencial teórico e texto do OCR.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/src/components/ui/button";
import {
  COMPETENCIAS,
  NOMES_COMPETENCIAS,
  type CorrecaoRedacao,
  type FonteCorrecao,
} from "@/src/redacao";

const TEMAS = [
  "Desafios da educação digital no Brasil",
  "A persistência da violência contra a mulher na sociedade brasileira",
  "O impacto das redes sociais na saúde mental dos jovens",
  "Caminhos para combater a evasão escolar no Brasil",
  "A importância da preservação da Amazônia para o futuro do país",
];
const OUTRO = "__outro";

const ROTULOS_FONTE: Record<FonteCorrecao, string> = {
  tutoria: "Corrigida pelo TutorIA",
  simulada: "Correção simulada (modo demo)",
  simulada_fallback: "TutorIA indisponível — correção simulada",
};

type RespostaApi = CorrecaoRedacao & { id?: string | null; persistido?: boolean };

function formatarTempo(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return m > 0 ? `${m}min ${s}s` : `${s}s`;
}

function ReferencialTeorico({ valor }: { valor: unknown }) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === "string") {
    return <p className="text-sm whitespace-pre-wrap">{valor}</p>;
  }
  if (Array.isArray(valor)) {
    return (
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {valor.map((item, i) => (
          <li key={i}>{typeof item === "string" ? item : JSON.stringify(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof valor === "object") {
    return (
      <dl className="space-y-2 text-sm">
        {Object.entries(valor as Record<string, unknown>).map(([chave, v]) => (
          <div key={chave}>
            <dt className="font-medium capitalize">
              {chave.replaceAll("_", " ")}
            </dt>
            <dd className="text-muted-foreground">
              {Array.isArray(v) ? (
                <ul className="list-disc pl-5">
                  {v.map((item, i) => (
                    <li key={i}>
                      {typeof item === "string" ? item : JSON.stringify(item)}
                    </li>
                  ))}
                </ul>
              ) : (
                String(v)
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return <p className="text-sm">{String(valor)}</p>;
}

export function TreinarRedacao({ alunoId }: { alunoId: string | null }) {
  const router = useRouter();
  const [temaSel, setTemaSel] = useState(TEMAS[0]);
  const [temaLivre, setTemaLivre] = useState("");
  const [modo, setModo] = useState<"texto" | "foto">("texto");
  const [texto, setTexto] = useState("");
  const [imagem, setImagem] = useState<string | null>(null);
  const [nomeImagem, setNomeImagem] = useState("");
  const [fase, setFase] = useState<"editando" | "enviando" | "erro">("editando");
  const [erro, setErro] = useState("");
  const [correcao, setCorrecao] = useState<RespostaApi | null>(null);
  const [segundos, setSegundos] = useState(0);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const tema = temaSel === OUTRO ? temaLivre.trim() : temaSel;

  useEffect(() => {
    if (fase !== "enviando") return;
    const timer = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [fase]);

  function lerArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      setImagem(typeof leitor.result === "string" ? leitor.result : null);
      setNomeImagem(arquivo.name);
    };
    leitor.readAsDataURL(arquivo);
  }

  async function enviar() {
    setErro("");
    setCorrecao(null);
    setSegundos(0);
    setFase("enviando");
    try {
      const resp = await fetch("/api/redacao/correcao", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(150_000),
        body: JSON.stringify({
          tema,
          ...(modo === "foto" ? { imagem_base64: imagem } : { texto }),
          ...(alunoId ? { aluno_id: alunoId } : {}),
        }),
      });
      const dados = (await resp.json()) as RespostaApi & { erro?: string };
      if (!resp.ok) throw new Error(dados.erro ?? `Erro ${resp.status}`);
      setCorrecao(dados);
      setFase("editando");
      router.refresh(); // recarrega o histórico renderizado no servidor
    } catch (e) {
      setErro(
        (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError"
          ? "A correção demorou demais. Tente de novo."
          : ((e as Error)?.message ?? "Falha ao corrigir a redação."),
      );
      setFase("erro");
    }
  }

  const prontoParaEnviar =
    tema.length > 0 && (modo === "texto" ? texto.trim().length >= 20 : !!imagem);

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5">
      {/* Escolha do tema */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="tema">
          Tema da redação
        </label>
        <select
          id="tema"
          value={temaSel}
          onChange={(e) => setTemaSel(e.target.value)}
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
        >
          {TEMAS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
          <option value={OUTRO}>Outro tema (digitar)</option>
        </select>
        {temaSel === OUTRO && (
          <input
            type="text"
            value={temaLivre}
            onChange={(e) => setTemaLivre(e.target.value)}
            placeholder="Digite o tema da proposta"
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
          />
        )}
      </div>

      {/* Modo de envio */}
      <div className="flex gap-2">
        {(
          [
            ["texto", "Digitar ou colar"],
            ["foto", "Foto da redação"],
          ] as const
        ).map(([valor, rotulo]) => (
          <Button
            key={valor}
            variant={modo === valor ? "default" : "outline"}
            size="sm"
            onClick={() => setModo(valor)}
          >
            {rotulo}
          </Button>
        ))}
      </div>

      {modo === "texto" ? (
        <div className="flex flex-col gap-2">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={10}
            placeholder="Escreva ou cole aqui a sua redação (mínimo de 20 caracteres)…"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
          />
          <p className="text-xs text-muted-foreground">
            {texto.trim().length} caracteres
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <input
            ref={arquivoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => lerArquivo(e.target.files?.[0])}
          />
          <Button variant="outline" onClick={() => arquivoRef.current?.click()}>
            {imagem ? `Trocar foto (${nomeImagem})` : "Escolher foto da redação"}
          </Button>
          {imagem && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imagem}
              alt="Foto da redação enviada"
              className="max-h-64 w-fit rounded-lg border border-border object-contain"
            />
          )}
        </div>
      )}

      {fase === "enviando" ? (
        <div
          role="status"
          className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-6 text-center"
        >
          <div className="size-6 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
          <p className="text-sm font-medium">
            Corrigindo sua redação… {formatarTempo(segundos)}
          </p>
          <p className="text-xs text-muted-foreground">
            A correção avalia as 5 competências uma a uma e pode levar até 2
            minutos. Não feche a página.
          </p>
        </div>
      ) : (
        <Button
          onClick={enviar}
          disabled={!prontoParaEnviar}
          size="lg"
          className="self-start"
        >
          Corrigir redação
        </Button>
      )}

      {fase === "erro" && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <p className="font-medium">Não deu para corrigir agora.</p>
          <p className="mt-1 text-muted-foreground">{erro}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setFase("editando")}
          >
            Tentar de novo
          </Button>
        </div>
      )}

      {correcao && (
        <div className="flex flex-col gap-5 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-medium">Resultado da correção</h2>
            <span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">
              {ROTULOS_FONTE[correcao.fonte]}
            </span>
          </div>

          <p className="text-3xl font-semibold tracking-tight">
            {correcao.pontuacao_total}
            <span className="text-base font-normal text-muted-foreground">
              {" "}
              / 1000
            </span>
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {COMPETENCIAS.map((n) => {
              const comp = correcao.competencias?.[n];
              const nota = comp?.nota ?? 0;
              return (
                <div
                  key={n}
                  className="flex flex-col gap-1.5 rounded-lg border border-border p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-medium">
                      Competência {n} — {NOMES_COMPETENCIAS[n]}
                    </p>
                    <p className="shrink-0 text-sm font-semibold">{nota}/200</p>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, (nota / 200) * 100)}%` }}
                    />
                  </div>
                  {comp?.comentario && (
                    <p className="text-xs text-muted-foreground">
                      {comp.comentario}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {correcao.feedback_geral && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">Feedback geral</h3>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                {correcao.feedback_geral}
              </p>
            </div>
          )}

          {correcao.referencial_teorico !== undefined && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">Referencial teórico</h3>
              <ReferencialTeorico valor={correcao.referencial_teorico} />
            </div>
          )}

          {correcao.ocr_text && (
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Texto lido da sua foto (OCR)
              </summary>
              <p className="mt-2 text-sm whitespace-pre-wrap text-muted-foreground">
                {correcao.ocr_text}
              </p>
            </details>
          )}

          <Button
            variant="outline"
            className="self-start"
            onClick={() => {
              setCorrecao(null);
              setTexto("");
              setImagem(null);
              setNomeImagem("");
            }}
          >
            Corrigir outra redação
          </Button>
        </div>
      )}
    </section>
  );
}
