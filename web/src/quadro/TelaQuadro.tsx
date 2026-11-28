"use client";

import { useParams, useSearchParams } from "next/navigation";
import { memo, useEffect } from "react";
import { ALTURA, LARGURA } from "./estado";
import type { EstadoQuadro } from "./tipos";
import { useSalaDoBot } from "./canal-livekit-bot";
import { EXEMPLOS } from "./exemplos";
import { PainelTeste } from "./PainelTeste";
import { Quadro } from "./Quadro";
import { useQuadro } from "./useQuadro";

/**
 * /quadro/<aula>: o compartilhamento de tela do bot (spec 05). Sem menus nem botões.
 *   Entra sozinha na sala `aula_<aula>` como `quadro` (só assina); o tópico `quadro` entra por `canal.enviar`.
 * /quadro/teste: o mesmo quadro + painel de teste embaixo (fora da área de 1280×720).
 * /quadro/teste?limpo=1: só o quadro, igual ao que o bot transmite; recebe os eventos de outra aba.
 */
export function TelaQuadro() {
  const { aula } = useParams<{ aula: string }>();
  const busca = useSearchParams();
  const limpo = aula !== "teste" || busca.has("limpo");
  const { caderno, canal } = useQuadro(aula);
  useSalaDoBot({ aula, papel: "quadro", aoQuadro: canal.enviar });
  const exemplo = aula === "teste" ? Number(busca.get("exemplo") ?? NaN) : NaN;

  // /quadro/teste?exemplo=0 desenha um exemplo inteiro de uma vez (screenshot, ensaio do pitch)
  useEffect(() => {
    const ex = EXEMPLOS[exemplo];
    if (ex) queueMicrotask(() => ex.eventos.forEach((ev) => canal.enviar(ev)));
  }, [exemplo, canal]);

  return (
    <main style={{ margin: 0, background: "#2b2823", minHeight: "100vh", width: "fit-content" }}>
      <QuadroInfinito folhas={caderno.folhas} atual={caderno.atual} />
      {!limpo && <PainelTeste canal={canal} aula={aula} />}
    </main>
  );
}

const Folha = memo(function Folha({ folha }: { folha: EstadoQuadro }) {
  return (
    <div style={{ width: LARGURA, height: ALTURA, flex: "none" }}>
      <Quadro estado={folha} />
    </div>
  );
});

/**
 * Quadro infinito para quem assiste no Meet: as folhas ficam lado a lado numa faixa contínua e a câmera
 * desliza até a folha em foco. Nada some: o que já foi desenhado continua à esquerda, como numa lousa longa.
 * O aluno não rola, mas vê o quadro andar e o mapa embaixo diz onde está.
 */
function QuadroInfinito({ folhas, atual }: { folhas: EstadoQuadro[]; atual: number }) {
  const total = folhas.length;
  return (
    <div style={{ width: LARGURA, height: ALTURA, overflow: "hidden", position: "relative" }}>
      <div
        style={{
          display: "flex",
          width: LARGURA * total,
          transform: `translateX(${-atual * LARGURA}px)`,
          transition: "transform 900ms cubic-bezier(0.65, 0, 0.35, 1)",
          willChange: "transform",
        }}
      >
        {folhas.map((f, i) => <Folha key={i} folha={f} />)}
      </div>
      {total > 1 && (
        <div
          aria-hidden
          style={{
            position: "absolute", right: 24, bottom: 18, display: "flex", gap: 6, alignItems: "center",
            padding: "6px 10px", borderRadius: 999, background: "rgba(28,39,53,0.08)",
          }}
        >
          {folhas.map((_, i) => (
            <span
              key={i}
              style={{
                width: i === atual ? 22 : 8, height: 8, borderRadius: 999,
                background: i === atual ? "#2458c6" : "rgba(28,39,53,0.3)", transition: "width 400ms ease",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
