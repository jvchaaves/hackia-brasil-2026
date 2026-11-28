"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MascoteSvg } from "./MascoteSvg";
import { PainelTesteMascote } from "./PainelTesteMascote";
import { validarEventoMascote, type EstadoMascote } from "./tipos";

/**
 * /tutor/<aula>: a câmera do bot no Meet (spec 09), 1280×720.
 * /tutor/teste: o mesmo palco + painel de teste embaixo.
 * Na M3 a página entra na sala do LiveKit: toca a voz do agente (que move a boca) e publica o microfone.
 * Até lá, recebe eventos `{ "v": 1, "tipo": "estado", "estado": "..." }` pelo BroadcastChannel `mascote:<aula>`.
 */
export function TelaTutor() {
  const { aula } = useParams<{ aula: string }>();
  const busca = useSearchParams();
  const teste = aula === "teste" && !busca.has("limpo");
  const inicial = validarEventoMascote({ estado: busca.get("estado") })?.estado ?? "parado"; // /tutor/teste?estado=pensando
  const [estado, setEstado] = useState<EstadoMascote>(inicial);
  const [medidor, setMedidor] = useState<(() => number) | undefined>();
  const [menosEstimulo, setMenosEstimulo] = useState(false);

  useEffect(() => {
    const bc = new BroadcastChannel(`mascote:${aula}`);
    bc.onmessage = (m) => {
      const ev = validarEventoMascote(m.data);
      if (ev) setEstado(ev.estado);
    };
    return () => bc.close();
  }, [aula]);

  return (
    <main style={{ margin: 0, background: "#0d1411", minHeight: "100vh", width: "fit-content" }}>
      <div style={{
        width: 1280, height: 720, display: "flex", alignItems: "center", justifyContent: "center",
        background: "radial-gradient(circle at 50% 45%, #fff7e6 0%, #ffe3a8 60%, #f5c56b 100%)",
      }}>
        <MascoteSvg estado={estado} obterBoca={medidor} menosEstimulo={menosEstimulo} />
      </div>
      {teste && (
        <PainelTesteMascote
          estado={estado}
          aoMudarEstado={setEstado}
          aoTerMedidor={(f) => setMedidor(() => f)}
          menosEstimulo={menosEstimulo}
          aoMenosEstimulo={setMenosEstimulo}
        />
      )}
    </main>
  );
}
