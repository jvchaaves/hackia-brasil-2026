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
      <QuadroInfinito folhas={caderno.folhas} atual={caderno.atual} geral={caderno.geral ?? null} />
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
function QuadroInfinito({ folhas, atual, geral }: { folhas: EstadoQuadro[]; atual: number; geral: [number, number] | null }) {
  const total = folhas.length;
  // Visão geral (o "cmd −" do quadro): a câmera se afasta e as folhas do assunto aparecem juntas numa grade.
  const [de, ate] = geral ?? [atual, atual];
  const n = ate - de + 1;
  const colunas = geral ? Math.ceil(Math.sqrt(n)) : 1;
  const linhas = geral ? Math.ceil(n / colunas) : 1;
  const escala = geral ? Math.min(1 / colunas, 1 / linhas) * 0.94 : 1;
  const largura = colunas * LARGURA * escala, altura = linhas * ALTURA * escala;
  const posicao = (i: number) => {
    if (!geral) return { x: (i - atual) * LARGURA, y: 0, s: 1 };
    const k = i - de;
    if (k < 0 || k >= n) return { x: (i < de ? -1 : 1) * LARGURA * 2, y: 0, s: escala };
    return {
      x: (LARGURA - largura) / 2 + (k % colunas) * LARGURA * escala,
      y: (ALTURA - altura) / 2 + Math.floor(k / colunas) * ALTURA * escala,
      s: escala,
    };
  };
  return (
    <div style={{ width: LARGURA, height: ALTURA, overflow: "hidden", position: "relative", background: geral ? "#e9e2d2" : undefined }}>
      {folhas.map((f, i) => {
        const p = posicao(i);
        return (
          <div
            key={i}
            style={{
              position: "absolute", left: 0, top: 0, transformOrigin: "0 0",
              transform: `translate(${p.x}px, ${p.y}px) scale(${p.s})`,
              transition: "transform 900ms cubic-bezier(0.65, 0, 0.35, 1)",
              boxShadow: geral ? "0 6px 24px rgba(28,39,53,0.18)" : undefined,
            }}
          >
            <Folha folha={f} />
          </div>
        );
      })}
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
