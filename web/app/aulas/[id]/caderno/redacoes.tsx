// V19 · Redações revisadas na aula, no caderno privado (Server Component; nada vai para o cliente).
// Regras em src/components/aula/documento-redacao.ts. Confere de novo posse e estado antes de
// ler `eventos`; no modo demo sem banco não mostra nada. Só texto do React: sem HTML cru.
import { FileText } from "lucide-react";
import { Erro } from "@/src/components/estado";
import { buscarAula } from "@/src/components/aula/dados";
import {
  carregarRedacoesDaAula,
  MAX_REDACOES,
  TIPO_EVENTO_REDACAO,
  type DocumentoRedacao,
} from "@/src/components/aula/documento-redacao";
import { demoSemBanco } from "@/src/lib/demo";
import { supabaseServer } from "@/src/lib/supabase";
import { falha, ok, type Resultado } from "@/src/lib/tipos";
import { NOMES_COMPETENCIAS, type NumeroCompetencia } from "@/src/redacao/tipos";

async function eventosRedacao(aulaId: string): Promise<Resultado<unknown[]>> {
  try {
    const { data, error } = await supabaseServer()
      .from("eventos")
      .select("dados")
      .eq("aula_id", aulaId)
      .eq("tipo", TIPO_EVENTO_REDACAO)
      .order("criado_em", { ascending: true })
      .limit(MAX_REDACOES * 5);
    if (error) return falha(error.message);
    return ok((data ?? []).map((l: { dados: unknown }) => l.dados));
  } catch (e) {
    return falha(e);
  }
}

export async function RedacoesDoCaderno({
  aulaId,
  alunoId,
  eventosQuadro,
}: {
  aulaId: string;
  alunoId: string;
  eventosQuadro: unknown[];
}) {
  const r = await carregarRedacoesDaAula(alunoId, aulaId, eventosQuadro, {
    demo: demoSemBanco(),
    buscarAula,
    buscarEventosRedacao: eventosRedacao,
  });
  if (r.tipo === "erro") return <Erro titulo="Não foi possível carregar as redações desta aula" detalhe={r.erro} />;
  if (r.tipo !== "ok") return null;
  return <DocumentosRedacao documentos={r.documentos} />;
}

/** Parte visual, síncrona (testável com renderToStaticMarkup). Lista vazia não ocupa espaço. */
export function DocumentosRedacao({ documentos }: { documentos: DocumentoRedacao[] }) {
  if (documentos.length === 0) return null;
  return (
    <section data-redacoes aria-labelledby="redacoes-titulo" className="flex flex-col gap-6">
      <h2 id="redacoes-titulo" className="text-xl font-bold tracking-tight print:break-before-page">
        {documentos.length > 1 ? "Redações revisadas na aula" : "Redação revisada na aula"}
      </h2>
      {documentos.map((doc, i) => (
        <Documento key={doc.id} doc={doc} numero={i + 1} total={documentos.length} />
      ))}
    </section>
  );
}

function nomeCompetencia(c: string | null): string | null {
  return c ? `Competência ${c} · ${NOMES_COMPETENCIAS[c as NumeroCompetencia]}` : null;
}

function Documento({ doc, numero, total }: { doc: DocumentoRedacao; numero: number; total: number }) {
  const real = doc.fonte === "tutoria";
  return (
    <article
      data-redacao={doc.id}
      className="flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none print:not-first-of-type:break-before-page"
    >
      <header className="flex items-start gap-3">
        <FileText className="mt-1 size-5 shrink-0 text-muted-foreground print:hidden" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted-foreground">
            {total > 1 ? `Redação ${numero} de ${total} · ` : ""}Texto original do aluno
          </p>
          <h3 className="text-lg leading-snug font-bold">{doc.tema || "Tema não informado"}</h3>
          {real ? null : (
            <p className="mt-1 text-xs text-muted-foreground">
              Correção simulada: os grifos são orientação da aula, não avaliação individual.
            </p>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-3">
        {doc.paragrafos.map((p) => (
          <div
            key={p.numero}
            data-paragrafo={p.numero}
            className="grid gap-2 break-inside-avoid md:grid-cols-[minmax(0,1fr)_18rem] md:gap-5 print:grid-cols-[minmax(0,1fr)_70mm] print:gap-5"
          >
            <p className="font-serif text-[1.02rem] leading-relaxed whitespace-pre-wrap">
              <span className="mr-2 align-top font-sans text-xs font-semibold text-muted-foreground select-none" aria-hidden>
                {p.numero}
              </span>
              <span className="sr-only">Parágrafo {p.numero}: </span>
              {p.segmentos.map((s, j) =>
                s.grifado ? (
                  <mark key={j} className="rounded-sm bg-amber-200 px-0.5 text-inherit">
                    {s.texto}
                  </mark>
                ) : (
                  <span key={j}>{s.texto}</span>
                ),
              )}
            </p>
            {p.grifos.length > 0 ? (
              <aside aria-label={`Revisão do parágrafo ${p.numero}`} className="flex flex-col gap-3 border-l-2 border-amber-300 pl-3 text-sm">
                {p.grifos.map((g, k) => (
                  <div key={k} className="flex flex-col gap-1">
                    <p className="font-serif italic">“{g.trecho}”</p>
                    {g.competencia ? (
                      <p className="text-xs font-semibold text-muted-foreground">{nomeCompetencia(g.competencia)}</p>
                    ) : null}
                    {real && g.competencia && doc.comentarios[g.competencia] ? (
                      <p className="text-xs text-muted-foreground">{doc.comentarios[g.competencia]}</p>
                    ) : null}
                    {g.tentativas.length > 0 ? (
                      <ol className="flex flex-col gap-1">
                        {g.tentativas.map((t, n) => (
                          <li key={n} className="rounded-lg bg-tutor-creme px-2 py-1 whitespace-pre-wrap print:bg-transparent print:px-0">
                            <span className="font-semibold">{`Tentativa ${n + 1}: `}</span>
                            {t}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-xs text-muted-foreground">Sem reescrita registrada.</p>
                    )}
                  </div>
                ))}
              </aside>
            ) : null}
          </div>
        ))}
      </div>
    </article>
  );
}
