// T16 · Resumo da aula (spec 06/07): markdown simples gerado pelo pós-aula.
// Renderizador mínimo: #/##/### títulos, listas "- ", **negrito**, parágrafos.
// Não renderiza HTML cru do modelo — só os marcadores acima (seguro por padrão).
import type { ReactNode } from "react";

/** **negrito** e *itálico* dentro de uma linha. */
function inline(texto: string): ReactNode[] {
  const partes = texto.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return partes.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**"))
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2)
      return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
}

export function MarkdownLite({ texto }: { texto: string }) {
  const linhas = texto.split("\n");
  const blocos: ReactNode[] = [];
  let lista: string[] = [];
  const fecharLista = (key: string) => {
    if (!lista.length) return;
    blocos.push(
      <ul key={key} className="list-disc space-y-1 pl-5 text-sm">
        {lista.map((it, j) => (
          <li key={j}>{inline(it)}</li>
        ))}
      </ul>,
    );
    lista = [];
  };

  for (const [i, bruta] of linhas.entries()) {
    const l = bruta.trimEnd();
    const t = l.trim();
    if (!t) {
      fecharLista(`l${i}`);
      continue;
    }
    if (t.startsWith("### ")) {
      fecharLista(`l${i}`);
      blocos.push(
        <h3 key={i} className="mt-3 text-sm font-semibold">
          {inline(t.slice(4))}
        </h3>,
      );
    } else if (t.startsWith("## ")) {
      fecharLista(`l${i}`);
      blocos.push(
        <h3 key={i} className="mt-3 font-semibold">
          {inline(t.slice(3))}
        </h3>,
      );
    } else if (t.startsWith("# ")) {
      fecharLista(`l${i}`);
      blocos.push(
        <h3 key={i} className="mt-3 font-semibold">
          {inline(t.slice(2))}
        </h3>,
      );
    } else if (/^[-*•]\s+/.test(t)) {
      lista.push(t.replace(/^[-*•]\s+/, ""));
    } else if (/^\d+[.)]\s+/.test(t)) {
      fecharLista(`l${i}`);
      blocos.push(
        <p key={i} className="text-sm leading-relaxed">
          {inline(t)}
        </p>,
      );
    } else {
      fecharLista(`l${i}`);
      blocos.push(
        <p key={i} className="text-sm leading-relaxed">
          {inline(t)}
        </p>,
      );
    }
  }
  fecharLista("fim");
  return <div className="flex flex-col gap-2">{blocos}</div>;
}
