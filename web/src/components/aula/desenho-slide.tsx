"use client";
// T31 · Um desenho do quadro dentro do slide de revisão. Reaproveita o renderer real
// (src/quadro/Quadro.tsx, 1280×720): monta um estado com só este elemento, numa área
// boa para o tipo, recorta essa área e escala para a largura do slide. Nada de desenho
// é reimplementado aqui. As fontes (classesFontes) vêm do ancestral servidor (slides.tsx).
import { useEffect, useMemo, useRef, useState } from "react";
import { aplicarEvento, estadoInicial, retanguloDaArea } from "@/src/quadro/estado";
import { Quadro } from "@/src/quadro/Quadro";
import type { Area, Elemento } from "@/src/quadro/tipos";

/**
 * Área do quadro onde o elemento fica sozinho. O slide tem ~1/3 da largura do quadro, então
 * a célula (395×257) sai quase em tamanho natural; a faixa inteira encolheria a letra demais.
 */
function areaNoSlide(el: Elemento): Area {
  switch (el.tipo) {
    case "titulo":
      return "topo";
    case "grafico_funcao":
      return "centro";
    case "diagrama": {
      const n = el.conteudo.nos.length;
      if (el.conteudo.forma === "ciclo") return "centro";
      if (el.conteudo.forma === "mapa") return n > 4 ? "superior" : "sup_centro";
      return n > 3 ? "centro" : "sup_centro"; // fluxo longo fica na vertical
    }
    case "formula":
      return el.conteudo.tex.length > 40 ? "superior" : "sup_centro";
    default:
      return "sup_centro"; // texto, figura
  }
}

export function DesenhoNoSlide({ elemento }: { elemento: Elemento }) {
  const area = areaNoSlide(elemento);
  const r = retanguloDaArea(area);
  const estado = useMemo(
    () => aplicarEvento(estadoInicial(), { tipo: "desenhar", elementos: [{ ...elemento, area }] }),
    [elemento, area],
  );

  // Margem de papel em volta da área (as letras manuscritas saem um pouco da célula).
  const M = 16;
  const largura = r.w + 2 * M;
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0);
  useEffect(() => {
    const no = caixa.current;
    if (!no) return;
    const medir = () => setEscala(no.clientWidth / largura);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(no);
    return () => obs.disconnect();
  }, [largura]);

  return (
    <div
      ref={caixa}
      className="my-3 overflow-hidden rounded-xl border border-border"
      style={{ aspectRatio: `${largura} / ${r.h + 2 * M}` }}
      role="img"
      aria-label={`Desenho do quadro (${elemento.tipo})`}
    >
      {escala > 0 && (
        <div
          style={{
            width: 1280,
            height: 720,
            transformOrigin: "0 0",
            transform: `scale(${escala}) translate(${M - r.x}px, ${M - r.y}px)`,
          }}
        >
          <Quadro estado={estado} />
        </div>
      )}
    </div>
  );
}
