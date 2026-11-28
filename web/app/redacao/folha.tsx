"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { caveat, kalam, patrick } from "./fontes";
import "./redacao.css";

export const LINHAS_FOLHA = 30;
export const LINHAS_MINIMO = 7;

// `k` = largura útil da linha medida em "em" de cada fonte. Calibrado para
// caber ~62 caracteres por linha (10 a 12 palavras), como à mão na folha do ENEM.
const ESTILOS = [
  { id: "cursiva", rotulo: "Cursiva", classe: caveat.className, k: 26.5 },
  { id: "manuscrita", rotulo: "Manuscrita", classe: kalam.className, k: 32 },
  { id: "forma", rotulo: "De forma", classe: patrick.className, k: 28 },
] as const;
type Estilo = (typeof ESTILOS)[number]["id"];

const contarPalavras = (t: string) =>
  t.trim().split(/\s+/).filter(Boolean).length;

export function FolhaRedacao({
  tema,
  texto,
  aoMudar,
  desativada,
}: {
  tema: string;
  texto: string;
  aoMudar: (v: string) => void;
  desativada?: boolean;
}) {
  const [estilo, setEstilo] = useState<Estilo>("cursiva");
  const [linhas, setLinhas] = useState(0);
  const [altura, setAltura] = useState(LINHAS_FOLHA);
  const espelho = useRef<HTMLDivElement>(null);
  const escrita = useRef<HTMLDivElement>(null);
  const idAjuda = useId();
  const atual = ESTILOS.find((e) => e.id === estilo) ?? ESTILOS[0];

  // Conta as linhas como a folha quebra: um espelho invisível com a mesma
  // fonte e largura do textarea mede a altura do texto.
  useLayoutEffect(() => {
    const el = espelho.current;
    const caixa = escrita.current;
    if (!el || !caixa) return;
    const medir = () => {
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 1;
      const escrito = texto.replace(/\s+$/, "");
      el.textContent = escrito;
      const usadas = escrito ? Math.round(el.scrollHeight / lh) : 0;
      el.textContent = texto.endsWith("\n")
        ? `${texto}\u200b`
        : texto || "\u200b";
      const comCursor = Math.round(el.scrollHeight / lh);
      setLinhas(usadas);
      setAltura(Math.max(LINHAS_FOLHA, comCursor));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(caixa);
    document.fonts?.ready.then(medir);
    return () => obs.disconnect();
  }, [texto, estilo]);

  const palavras = contarPalavras(texto);
  const caracteres = texto.trim().length;
  const situacao =
    linhas === 0
      ? "vazia"
      : linhas < LINHAS_MINIMO
        ? "curta"
        : linhas > LINHAS_FOLHA
          ? "longa"
          : "ok";

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">Estilo da letra</legend>
        <span
          className="text-xs font-semibold text-muted-foreground"
          aria-hidden
        >
          Letra
        </span>
        {ESTILOS.map((e) => (
          <label
            key={e.id}
            className="group/letra relative flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground transition-[color,background-color,border-color,transform] duration-200 hover:-translate-y-px hover:border-tutor-azul/40 hover:text-tutor-azul-forte active:scale-95 has-checked:border-tutor-azul has-checked:bg-tutor-lilas-fundo has-checked:text-tutor-azul-forte has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="estilo-letra"
              value={e.id}
              checked={estilo === e.id}
              onChange={() => setEstilo(e.id)}
              className="sr-only"
            />
            <span
              className={`${e.classe} text-base leading-none text-[#1f3c96]`}
              aria-hidden
            >
              Aa
            </span>
            {e.rotulo}
          </label>
        ))}
      </fieldset>

      <div className={`rd-folha -mx-3 sm:mx-0`}>
        <div className="rd-cabecalho">
          <p className="text-[0.65rem] font-bold tracking-wider text-tutor-azul-forte uppercase">
            Folha de redação · ENEM
          </p>
          <p className="min-w-0 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Tema:</span>{" "}
            {tema || "—"}
          </p>
        </div>
        <div className="rd-corpo" style={{ "--k": atual.k } as CSSProperties}>
          <ol className="rd-numeros" aria-hidden>
            {Array.from({ length: altura }, (_, i) => (
              <li
                key={i}
                data-preenchida={
                  i < linhas && i < LINHAS_FOLHA ? "" : undefined
                }
                data-excesso={i >= LINHAS_FOLHA ? "" : undefined}
              >
                {i + 1}
              </li>
            ))}
          </ol>
          <div ref={escrita} className="rd-escrita">
            {linhas > LINHAS_FOLHA ? (
              <div
                className="rd-excesso"
                style={{
                  top: `calc(${LINHAS_FOLHA} * var(--lh))`,
                  height: `calc(${altura - LINHAS_FOLHA} * var(--lh))`,
                }}
              />
            ) : null}
            <div
              className="rd-marca"
              style={{
                top: `calc(${LINHAS_MINIMO} * var(--lh) - var(--lh) * 0.1)`,
              }}
              aria-hidden
            >
              <span>mínimo</span>
            </div>
            <div
              className="rd-marca"
              data-fim=""
              style={{
                top: `calc(${LINHAS_FOLHA} * var(--lh) - var(--lh) * 0.1)`,
              }}
              aria-hidden
            >
              <span>fim da folha</span>
            </div>
            <textarea
              value={texto}
              onChange={(e) => aoMudar(e.target.value)}
              disabled={desativada}
              name="texto"
              lang="pt-BR"
              spellCheck
              aria-label="Texto da redação"
              aria-describedby={idAjuda}
              placeholder="Comece a escrever aqui. A letra aparece como numa folha de verdade…"
              className={`rd-texto ${atual.classe}`}
              style={{ "--n": altura } as CSSProperties}
            />
            <div
              ref={espelho}
              className={`rd-espelho ${atual.classe}`}
              aria-hidden
            />
          </div>
        </div>
      </div>

      <div id={idAjuda} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
          <span>
            <strong
              className={`text-sm ${situacao === "longa" ? "text-red-700" : "text-foreground"}`}
            >
              {linhas}
            </strong>{" "}
            de {LINHAS_FOLHA} linhas
          </span>
          <span>{palavras} palavras</span>
          <span>{caracteres} caracteres</span>
        </div>
        <div
          className="flex h-1.5 gap-px overflow-hidden rounded-full"
          aria-hidden
        >
          {Array.from({ length: LINHAS_FOLHA }, (_, i) => (
            <span
              key={i}
              className={`flex-1 transition-colors duration-200 ${
                i < linhas
                  ? situacao === "longa"
                    ? "bg-red-500"
                    : i < LINHAS_MINIMO && situacao === "curta"
                      ? "bg-tutor-ambar"
                      : "bg-tutor-teal-forte"
                  : i === LINHAS_MINIMO - 1
                    ? "bg-tutor-ambar/40"
                    : "bg-muted"
              }`}
            />
          ))}
        </div>
        <p role="status" className="flex items-start gap-1.5 text-xs">
          {situacao === "curta" ? (
            <>
              <AlertTriangle
                className="mt-px size-3.5 shrink-0 text-amber-600"
                aria-hidden
              />
              <span className="text-amber-800">
                Abaixo do mínimo: no ENEM, texto com até {LINHAS_MINIMO} linhas
                recebe nota zero.
              </span>
            </>
          ) : situacao === "longa" ? (
            <>
              <AlertTriangle
                className="mt-px size-3.5 shrink-0 text-red-600"
                aria-hidden
              />
              <span className="text-red-700">
                Passou de {LINHAS_FOLHA} linhas: na prova, o que passa da linha{" "}
                {LINHAS_FOLHA} não é lido.
              </span>
            </>
          ) : situacao === "ok" ? (
            <>
              <CheckCircle2
                className="mt-px size-3.5 shrink-0 text-tutor-teal-forte"
                aria-hidden
              />
              <span className="text-muted-foreground">
                Tamanho dentro da folha do ENEM.
              </span>
            </>
          ) : (
            <>
              <Info
                className="mt-px size-3.5 shrink-0 text-tutor-azul"
                aria-hidden
              />
              <span className="text-muted-foreground">
                A folha simula a sua letra: cerca de 10 a 12 palavras por linha,
                de {LINHAS_MINIMO} a {LINHAS_FOLHA} linhas.
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
