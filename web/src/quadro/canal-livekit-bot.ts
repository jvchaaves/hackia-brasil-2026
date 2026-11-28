"use client";

import { useEffect, useRef } from "react";
import type { Papel } from "../sala/regras";
import { useSala } from "../sala/useSala";
import { atrasoReentrada, CONEXAO_ESTAVEL_MS, usaSala } from "./canal-livekit";

interface Opcoes {
  aula: string;
  papel: Exclude<Papel, "aluno">;
  aoQuadro?: (evento: unknown) => void;
}

/**
 * Sala das páginas do bot (/quadro/<aula> e /tutor/<aula>): entra sozinha em `aula_<aula>` e entra de novo
 * se cair ou falhar (token 503, sem rede). Ao reentrar, o quadro aplica o `estado_completo` quando o agente
 * o republicar (D15 — ainda pendente no agente).
 * Para `teste` fica inerte. Erro nunca vai para a tela (é o que o bot transmite): só para o console.
 */
export function useSalaDoBot({ aula, papel, aoQuadro }: Opcoes) {
  const ativo = usaSala(aula);
  const sala = useSala({ aula, papel, aoQuadro, autoConectar: ativo });
  const { conexao, erro, erroMicrofone, audioBloqueado, entrar, liberarAudio } = sala;
  const tentativas = useRef(0);

  useEffect(() => {
    if (!ativo) return;
    if (conexao === "conectado") {
      // Só zera o backoff depois de ficar estável; se cair antes (identidade duplicada), o cleanup cancela.
      const t = setTimeout(() => { tentativas.current = 0; }, CONEXAO_ESTAVEL_MS);
      return () => clearTimeout(t);
    }
    if (conexao !== "erro") return;
    const atraso = atrasoReentrada(tentativas.current++);
    console.warn(`[${papel}] sala aula_${aula}: ${erro ?? "falhou"} Nova tentativa em ${Math.round(atraso / 1000)} s.`);
    const t = setTimeout(() => void entrar(), atraso);
    return () => clearTimeout(t);
  }, [ativo, conexao, erro, entrar, aula, papel]);

  useEffect(() => {
    if (ativo && erroMicrofone) console.warn(`[${papel}] microfone: ${erroMicrofone}`);
  }, [ativo, erroMicrofone, papel]);

  // Fora do bot (navegador comum), o autoplay pode estar bloqueado: o primeiro clique na página libera o som.
  useEffect(() => {
    if (!ativo || !audioBloqueado) return;
    const liberar = () => void liberarAudio();
    window.addEventListener("pointerdown", liberar, { once: true });
    return () => window.removeEventListener("pointerdown", liberar);
  }, [ativo, audioBloqueado, liberarAudio]);

  return sala;
}
