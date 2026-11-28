"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { usaSala } from "../quadro/canal-livekit";
import { useSalaDoBot } from "../quadro/canal-livekit-bot";
import { CenarioSala } from "./FundoSala";
import { MascoteSvg } from "./MascoteSvg";
import { PainelTesteMascote } from "./PainelTesteMascote";
import { lerFundo, TRANSICAO_CENARIO_MS, validarEventoCenario, validarEventoMascote, type EstadoMascote, type Fundo } from "./tipos";

/**
 * /tutor/<aula>: a câmera do bot no Meet (spec 09), 1280×720.
 * /tutor/teste: o mesmo palco + painel de teste embaixo.
 * Outras aulas entram sozinhas na sala `aula_<aula>` como `mascote`: tocam a voz do agente e publicam o microfone
 * (no Meet, o áudio da reunião que o Recall entrega). Estado por `estadoMascote`, boca por `medirBoca` do useSala.
 * `teste` recebe `{ "v": 1, "tipo": "estado", "estado": "..." }` pelo BroadcastChannel `mascote:<aula>` e pelo painel.
 * Cenário: `?fundo=` é o padrão inicial; `{ "tipo": "cenario", "fundo": "..." }` (do agente, ou do BroadcastChannel
 * em `teste`) troca o fundo com crossfade de 600 ms. Com menos estímulo, troca na hora.
 */
export function TelaTutor() {
  const { aula } = useParams<{ aula: string }>();
  const busca = useSearchParams();
  const teste = aula === "teste" && !busca.has("limpo");
  const inicial = validarEventoMascote({ estado: busca.get("estado") })?.estado ?? "parado"; // /tutor/teste?estado=pensando
  const fundoInicial = lerFundo(busca.get("fundo")); // /tutor/<aula>?fundo=lousa|quadro_branco|projetor|biblioteca
  const [cenarioLocal, setCenarioLocal] = useState<Fundo | null>(null);
  const [estadoLocal, setEstado] = useState<EstadoMascote>(inicial);
  const [medidorLocal, setMedidor] = useState<(() => number) | undefined>();
  const [menosEstimulo, setMenosEstimulo] = useState(false);
  const naSala = usaSala(aula);
  const sala = useSalaDoBot({ aula, papel: "mascote" });
  // Sem sala (sem LiveKit, sem rede, agente fora), o useSala devolve `parado` e nenhuma boca.
  const estado = naSala ? sala.estadoMascote : estadoLocal;
  const medidor = naSala ? sala.medirBoca : medidorLocal;
  const fundo = (naSala ? sala.cenario : cenarioLocal) ?? fundoInicial;

  useEffect(() => {
    if (naSala) return;
    const bc = new BroadcastChannel(`mascote:${aula}`);
    bc.onmessage = (m) => {
      const ev = validarEventoMascote(m.data);
      if (ev) setEstado(ev.estado);
      const cena = validarEventoCenario(m.data);
      if (cena) setCenarioLocal(cena.fundo);
    };
    return () => bc.close();
  }, [aula, naSala]);

  return (
    <main style={{ margin: 0, background: "#0d1411", minHeight: "100vh", width: "fit-content" }}>
      <div style={{
        width: 1280, height: 720, display: "flex", alignItems: "center", justifyContent: "center",
        position: "relative", isolation: "isolate",
        background: "radial-gradient(circle at 50% 45%, #fff7e6 0%, #ffe3a8 60%, #f5c56b 100%)",
      }}>
        <CenarioSala fundo={fundo} duracao={menosEstimulo ? 0 : TRANSICAO_CENARIO_MS} />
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
