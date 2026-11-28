"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect } from "react";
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
  const { estado, canal } = useQuadro(aula);
  useSalaDoBot({ aula, papel: "quadro", aoQuadro: canal.enviar });
  const exemplo = aula === "teste" ? Number(busca.get("exemplo") ?? NaN) : NaN;

  // /quadro/teste?exemplo=0 desenha um exemplo inteiro de uma vez (screenshot, ensaio do pitch)
  useEffect(() => {
    const ex = EXEMPLOS[exemplo];
    if (ex) queueMicrotask(() => ex.eventos.forEach((ev) => canal.enviar(ev)));
  }, [exemplo, canal]);

  return (
    <main style={{ margin: 0, background: "#2b2823", minHeight: "100vh", width: "fit-content" }}>
      <Quadro estado={estado} />
      {!limpo && <PainelTeste canal={canal} aula={aula} />}
    </main>
  );
}
