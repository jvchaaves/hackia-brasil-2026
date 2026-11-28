// V18 · Leitura do caderno no Supabase (só servidor). As regras ficam em ./caderno.ts.
import { buscarAula } from "@/src/components/aula/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { supabaseServer } from "@/src/lib/supabase";
import { falha, ok, type Aula, type Resultado } from "@/src/lib/tipos";
import { carregarCaderno, type Caderno, type LinhaQuadro } from "./caderno";
import { TIPO_EVENTO_REDACAO } from "./documento-redacao";

export type CadernoDaAula = Caderno<Aula> | { tipo: "demo" };

export async function paginaQuadro(aulaId: string, de: number, ate: number): Promise<Resultado<LinhaQuadro[]>> {
  try {
    const { data, error } = await supabaseServer()
      .from("quadro_eventos")
      .select("seq, payload")
      .eq("aula_id", aulaId)
      .order("seq", { ascending: true })
      .range(de, ate);
    if (error) return falha(error.message);
    return ok((data ?? []) as LinhaQuadro[]);
  } catch (e) {
    return falha(e);
  }
}

/** Sessão já resolvida pela página. Modo demo sem banco não tem `quadro_eventos`: diz isso. */
export async function lerCaderno(alunoId: string, aulaId: string): Promise<CadernoDaAula> {
  const demo = demoSemBanco();
  const caderno = await carregarCaderno(alunoId, aulaId, {
    buscarAula,
    buscarPagina: demo ? async () => ok([]) : paginaQuadro,
  });
  if (caderno.tipo === "ok" && demo) return { tipo: "demo" };
  return caderno;
}

/**
 * O caderno desta aula tem o que mostrar (algo no quadro ou redação revisada)?
 * `null` = não deu para saber (sem banco ou erro): quem chama decide o que fazer.
 */
export async function cadernoTemConteudo(aulaId: string): Promise<boolean | null> {
  if (demoSemBanco()) return null;
  try {
    const db = supabaseServer();
    const [quadro, redacoes] = await Promise.all([
      db.from("quadro_eventos").select("seq").eq("aula_id", aulaId).limit(1),
      db.from("eventos").select("id").eq("aula_id", aulaId).eq("tipo", TIPO_EVENTO_REDACAO).limit(1),
    ]);
    if (quadro.error || redacoes.error) return null;
    return (quadro.data?.length ?? 0) + (redacoes.data?.length ?? 0) > 0;
  } catch {
    return null;
  }
}
