// Gráficos do painel de progresso: HTML/CSS + SVG próprios (sem lib).
// Cada gráfico tem resumo em texto para leitor de tela e não depende só de cor.
import type { LucideIcon } from "lucide-react";

const pct = (n: number) => `${Math.round(n)}%`;

export function Painel({
  titulo,
  descricao,
  Icone,
  acao,
  className = "",
  children,
}: {
  titulo: string;
  descricao?: string;
  Icone?: LucideIcon;
  acao?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`cartao flex min-w-0 flex-col gap-4 p-4 sm:p-5 ${className}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-balance">
            {Icone ? (
              <Icone className="size-4 shrink-0 text-tutor-azul" aria-hidden />
            ) : null}
            {titulo}
          </h2>
          {descricao ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

export function Metrica({
  rotulo,
  valor,
  detalhe,
  Icone,
  cor,
  barra,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  Icone: LucideIcon;
  cor: string;
  /** 0–100: mini barra de progresso sob o número. */
  barra?: number;
}) {
  return (
    <div className="cartao elevar flex min-w-0 flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-xs font-semibold text-muted-foreground">
          {rotulo}
        </dt>
        <span className={`ladrilho size-7 ${cor}`} aria-hidden>
          <Icone className="size-3.5" />
        </span>
      </div>
      <dd className="flex flex-col gap-1.5">
        <span className="text-2xl leading-none font-bold tabular-nums sm:text-3xl">
          {valor}
        </span>
        {barra !== undefined ? (
          <span
            className="block h-1.5 overflow-hidden rounded-full bg-muted"
            aria-hidden
          >
            <span
              className="crescer block h-full rounded-full bg-tutor-teal-forte"
              style={{
                width: `${Math.max(2, barra)}%`,
                animationDelay: "250ms",
              }}
            />
          </span>
        ) : null}
        {detalhe ? (
          <span className="truncate text-xs text-muted-foreground">
            {detalhe}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export type PontoEvolucao = {
  id: string;
  rotulo: string;
  tema: string;
  certas: number;
  total: number;
};

/** Linha do % de acerto aula a aula (eixo x = aulas em ordem). */
export function GraficoEvolucao({ pontos }: { pontos: PontoEvolucao[] }) {
  if (pontos.length === 0)
    return (
      <SemDados texto="Responda os exercícios de uma aula para ver a evolução." />
    );
  const n = pontos.length;
  const xs = pontos.map((_, i) => (n === 1 ? 50 : 4 + (i * 92) / (n - 1)));
  const ys = pontos.map((p) => 100 - (p.certas / p.total) * 100);
  const linha = xs
    .map((x, i) => `${x.toFixed(2)},${ys[i].toFixed(2)}`)
    .join(" ");
  const area = `${xs[0].toFixed(2)},100 ${linha} ${xs[n - 1].toFixed(2)},100`;
  const media =
    pontos.reduce((s, p) => s + p.certas, 0) /
    pontos.reduce((s, p) => s + p.total, 0);

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div
          className="flex h-44 flex-col justify-between py-0 text-right text-[0.65rem] text-muted-foreground tabular-nums sm:h-52"
          aria-hidden
        >
          {[100, 75, 50, 25, 0].map((v) => (
            <span key={v} className="-my-1.5 leading-3">
              {v}%
            </span>
          ))}
        </div>
        <div className="relative h-44 flex-1 sm:h-52">
          {[0, 25, 50, 75, 100].map((v) => (
            <span
              key={v}
              className={`absolute inset-x-0 border-t ${v === 100 ? "border-border" : "border-dashed border-border/70"}`}
              style={{ top: `${v}%` }}
            />
          ))}
          <span
            className="absolute inset-x-0 border-t-2 border-dotted border-tutor-ambar"
            style={{ top: `${100 - media * 100}%` }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="desenhar absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            <defs>
              <linearGradient id="evolucao-area" x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--tutor-azul)"
                  stopOpacity="0.28"
                />
                <stop
                  offset="100%"
                  stopColor="var(--tutor-azul)"
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            {n > 1 ? (
              <>
                <polygon points={area} fill="url(#evolucao-area)" />
                <polyline
                  points={linha}
                  fill="none"
                  stroke="var(--tutor-azul-forte)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            ) : null}
          </svg>
          {pontos.map((p, i) => {
            const lado = xs[i] < 25 ? "esq" : xs[i] > 75 ? "dir" : undefined;
            return (
              <span
                key={p.id}
                tabIndex={0}
                aria-label={`${p.rotulo}, ${p.tema}: ${p.certas} de ${p.total} certas`}
                className="tem-dica group/ponto absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none"
                style={{ left: `${xs[i]}%`, top: `${ys[i]}%` }}
              >
                <span
                  className="estourar block size-full rounded-full border-2 border-card bg-tutor-azul-forte shadow-[0_0_0_3px_rgb(71_110_228/0.2)] transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/ponto:scale-150 group-focus-visible/ponto:scale-150 group-focus-visible/ponto:ring-2 group-focus-visible/ponto:ring-ring"
                  style={{ animationDelay: `${400 + i * 110}ms` }}
                />
                <span
                  className="estourar absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-[0.65rem] font-bold whitespace-nowrap text-background tabular-nums transition-opacity group-hover/ponto:opacity-0 group-focus-visible/ponto:opacity-0"
                  style={{ animationDelay: `${450 + i * 110}ms` }}
                  aria-hidden
                >
                  {pct((p.certas / p.total) * 100)}
                </span>
                <span className="dica" data-lado={lado} aria-hidden>
                  <span className="block font-bold">{p.tema}</span>
                  <span className="tabular-nums opacity-80">
                    {p.rotulo} · {p.certas} de {p.total} certas
                  </span>
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <div
        className="relative ml-8 h-8 text-[0.65rem] text-muted-foreground"
        aria-hidden
      >
        {pontos.map((p, i) => (
          <span
            key={p.id}
            className="absolute flex max-w-24 -translate-x-1/2 flex-col items-center text-center"
            style={{ left: `${xs[i]}%` }}
          >
            <span className="tabular-nums">{p.rotulo}</span>
            <span className="w-full truncate font-semibold text-foreground">
              {p.tema}
            </span>
          </span>
        ))}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full bg-tutor-azul-forte"
            aria-hidden
          />{" "}
          acerto por aula
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-4 border-t-2 border-dotted border-tutor-ambar"
            aria-hidden
          />{" "}
          média{" "}
          <strong className="text-foreground tabular-nums">
            {pct(media * 100)}
          </strong>
        </span>
        <span className="sr-only">
          {pontos
            .map(
              (p) => `${p.rotulo}, ${p.tema}: ${p.certas} de ${p.total} certas`,
            )
            .join("; ")}
        </span>
      </figcaption>
    </figure>
  );
}

export type LinhaMateria = {
  id: string;
  nome: string;
  certas: number;
  erradas: number;
  aulas: number;
  Icone: LucideIcon;
  cor: string;
};

/** Barra empilhada certas × erradas por matéria. */
export function AcertoPorMateria({ linhas }: { linhas: LinhaMateria[] }) {
  if (linhas.length === 0)
    return <SemDados texto="Sem aulas feitas neste período." />;
  return (
    <div className="flex flex-col gap-4">
      <ul className="lista-foco flex flex-col gap-3.5">
        {linhas.map((l, i) => {
          const total = l.certas + l.erradas;
          return (
            <li key={l.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-sm">
                <span className={`ladrilho size-6 ${l.cor}`} aria-hidden>
                  <l.Icone className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {l.nome}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {total > 0
                    ? `${l.certas}/${total} · ${pct((l.certas / total) * 100)}`
                    : `${l.aulas} aula${l.aulas === 1 ? "" : "s"}, sem exercícios`}
                </span>
              </div>
              <div
                className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted"
                aria-hidden
              >
                {total > 0 ? (
                  <>
                    <span
                      className="crescer h-full rounded-full bg-tutor-teal-forte"
                      style={{
                        width: `${(l.certas / total) * 100}%`,
                        animationDelay: `${200 + i * 90}ms`,
                      }}
                    />
                    <span
                      className="crescer h-full flex-1 rounded-full bg-tutor-rosa"
                      style={{ animationDelay: `${320 + i * 90}ms` }}
                    />
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Legenda
        itens={[
          ["bg-tutor-teal-forte", "certas"],
          ["bg-tutor-rosa", "erradas"],
        ]}
      />
    </div>
  );
}

export type LinhaTema = {
  tema: string;
  duvidas: number;
  erros: number;
  materia: string;
};

/** Onde o aluno trava: dúvidas da chamada + erros nos exercícios por tema. */
export function TravasPorTema({ linhas }: { linhas: LinhaTema[] }) {
  if (linhas.length === 0)
    return <SemDados texto="Nada travado por aqui. Boa!" />;
  const max = Math.max(...linhas.map((l) => l.duvidas + l.erros));
  return (
    <div className="flex flex-col gap-4">
      <ul className="lista-foco flex flex-col gap-3">
        {linhas.map((l, i) => {
          const total = l.duvidas + l.erros;
          return (
            <li key={`${l.materia}|${l.tema}`} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-semibold first-letter:uppercase">
                    {l.tema}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {" "}
                    · {l.materia}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-bold tabular-nums">
                  {total}
                </span>
              </div>
              <div
                className="crescer flex h-2 gap-0.5"
                style={{
                  width: `${(total / max) * 100}%`,
                  animationDelay: `${200 + i * 70}ms`,
                }}
                aria-hidden
              >
                {l.duvidas > 0 ? (
                  <span
                    className="h-full rounded-full bg-tutor-ambar"
                    style={{ flexGrow: l.duvidas }}
                  />
                ) : null}
                {l.erros > 0 ? (
                  <span
                    className="h-full rounded-full bg-tutor-rosa"
                    style={{ flexGrow: l.erros }}
                  />
                ) : null}
              </div>
              <span className="sr-only">
                {l.duvidas} dúvida{l.duvidas === 1 ? "" : "s"} e {l.erros} erro
                {l.erros === 1 ? "" : "s"}
              </span>
            </li>
          );
        })}
      </ul>
      <Legenda
        itens={[
          ["bg-tutor-ambar", "dúvida na aula"],
          ["bg-tutor-rosa", "erro em exercício"],
        ]}
      />
    </div>
  );
}

export type Dia = {
  chave: string;
  semana: string;
  dia: string;
  hoje: boolean;
  feitas: { tema: string; materia: string }[];
  marcadas: { tema: string; materia: string }[];
};

/** Faixa de dias: aulas feitas (cheio) e marcadas (contorno). */
export function Ritmo({ dias }: { dias: Dia[] }) {
  return (
    <div className="flex flex-col gap-4">
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {dias.map((d, idx) => {
          const feita = d.feitas.length > 0;
          const marcada = d.marcadas.length > 0;
          const titulo = [
            ...d.feitas.map((a) => `feita: ${a.tema} (${a.materia})`),
            ...d.marcadas.map((a) => `marcada: ${a.tema} (${a.materia})`),
          ].join(", ");
          return (
            <li key={d.chave} className="flex flex-col items-center gap-1">
              <span className="text-[0.6rem] font-semibold text-muted-foreground uppercase">
                {d.semana}
              </span>
              <span
                tabIndex={titulo ? 0 : undefined}
                className={`tem-dica relative flex aspect-square w-full max-w-11 items-center justify-center rounded-lg text-xs font-bold tabular-nums transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] focus-visible:outline-none ${titulo ? "hover:-translate-y-0.5 hover:scale-110 focus-visible:scale-110" : ""} ${
                  feita
                    ? "bg-tutor-teal-forte text-white"
                    : marcada
                      ? "border-2 border-dashed border-tutor-azul text-tutor-azul-forte"
                      : "bg-muted text-muted-foreground"
                } ${d.hoje ? "ring-2 ring-tutor-ambar ring-offset-2 ring-offset-card" : ""}`}
              >
                {d.dia}
                {titulo ? (
                  <span
                    className="dica font-semibold"
                    data-lado={
                      idx % 7 < 2 ? "esq" : idx % 7 > 4 ? "dir" : undefined
                    }
                    aria-hidden
                  >
                    {titulo}
                  </span>
                ) : null}
              </span>
              <span className="sr-only">
                {d.hoje ? "hoje, " : ""}
                {titulo || "sem aula"}
              </span>
            </li>
          );
        })}
      </ol>
      <Legenda
        itens={[
          ["bg-tutor-teal-forte", "aula feita"],
          ["border border-dashed border-tutor-azul", "aula marcada"],
          ["border-2 border-tutor-ambar", "hoje"],
        ]}
      />
    </div>
  );
}

function Legenda({ itens }: { itens: [string, string][] }) {
  return (
    <ul
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-hidden
    >
      {itens.map(([cor, rotulo]) => (
        <li key={rotulo} className="inline-flex items-center gap-1.5">
          <span className={`size-2.5 rounded-sm ${cor}`} />
          {rotulo}
        </li>
      ))}
    </ul>
  );
}

function SemDados({ texto }: { texto: string }) {
  return (
    <p className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
      {texto}
    </p>
  );
}
