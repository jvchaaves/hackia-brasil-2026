"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { MascoteSvg } from "@/src/mascote/MascoteSvg";
import { Quadro } from "@/src/quadro/Quadro";
import { ALTURA, LARGURA } from "@/src/quadro/estado";
import type { EstadoQuadro } from "@/src/quadro/tipos";
import { useQuadro } from "@/src/quadro/useQuadro";
import { useSala, type EstadoConexao } from "@/src/sala/useSala";
import { capturarMicrofone, definirMudo } from "./microfone";

// T19 · Tela da sala própria. Reaproveita o useSala (V6) e o Quadro do Marcello sem mudança:
// os eventos do tópico `quadro` entram pela fachada `canal.enviar` do useQuadro.
// V18 · O quadro é um caderno: todas as folhas em rolagem. Ao vivo, a rolagem segue a folha em foco (a do Meet);
// se o aluno rolar, para de seguir até ele tocar em "Seguir ao vivo".

const ROTULO: Record<EstadoConexao, string> = {
  desconectado: "Fora da sala",
  conectando: "Conectando…",
  conectado: "Conectado",
  reconectando: "Reconectando…",
  erro: "Erro na conexão",
};

const COR: Record<EstadoConexao, string> = {
  desconectado: "bg-muted-foreground/50",
  conectando: "bg-tutor-ambar animate-pulse",
  conectado: "bg-tutor-teal-forte",
  reconectando: "bg-tutor-ambar animate-pulse",
  erro: "bg-destructive",
};

const AGENTE: Record<string, string> = {
  initializing: "o tutor está chegando…",
  listening: "o tutor está ouvindo",
  thinking: "o tutor está pensando…",
  speaking: "o tutor está falando",
  idle: "o tutor está na sala",
};

/** Mensagem do useSala quando a rota do token devolve 503 `livekit_nao_configurado`. */
const SEM_LIVEKIT = /não está configurada/i;

/** Escala de uma folha de 1280×720 para caber inteira na área de rolagem (largura e altura), sem passar de 1. */
function useEscala() {
  const ref = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.5);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const { clientWidth: w, clientHeight: h } = el;
      // folga: rótulo da folha (28 px) e o respiro da rolagem
      if (w > 0 && h > 0) setEscala(Math.min(1, (w - 16) / LARGURA, (h - 56) / ALTURA));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return { ref, escala };
}

/** Uma folha do caderno. Memo: folhas antigas não mudam de referência e não redesenham a cada evento. */
const Folha = memo(function Folha({ folha, numero, escala, emFoco }: { folha: EstadoQuadro; numero: number; escala: number; emFoco: boolean }) {
  return (
    <section aria-label={`Folha ${numero}`} data-folha={numero} className="flex scroll-mt-2 flex-col gap-1">
      <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        Folha {numero}
        {emFoco && <span className="selo bg-tutor-teal-forte/15 text-tutor-teal-forte">no Meet agora</span>}
      </p>
      <div
        className={`cartao overflow-hidden ${emFoco ? "ring-2 ring-tutor-teal-forte/60" : ""}`}
        style={{ width: LARGURA * escala, height: ALTURA * escala }}
      >
        <div style={{ width: LARGURA, height: ALTURA, transform: `scale(${escala})`, transformOrigin: "top left" }}>
          <Quadro estado={folha} />
        </div>
      </div>
    </section>
  );
});

/** Teclas que rolam a área: o aluno assumiu a leitura e o caderno para de seguir o tutor. */
const TECLAS_DE_ROLAGEM = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export function SalaAluno({ sala, tema, voltar, demo }: { sala: string; tema: string; voltar: string; demo: boolean }) {
  const { caderno, canal } = useQuadro(sala);
  const s = useSala({ aula: sala, papel: "aluno", aoQuadro: canal.enviar });
  const [mudo, setMudo] = useState(false);
  const { ref, escala } = useEscala();
  const [aoVivo, setAoVivo] = useState(true);
  const folhas = useRef<(HTMLElement | null)[]>([]);
  const { atual } = caderno;
  const total = caderno.folhas.length;

  // Ao vivo: leva a folha em foco para a vista quando o foco muda ou nasce folha nova.
  useEffect(() => {
    if (aoVivo) folhas.current[atual]?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [aoVivo, atual, total]);
  const largarAoVivo = () => setAoVivo(false);

  // Captura a faixa do microfone antes de entrar, para o botão de mutar funcionar.
  useEffect(() => capturarMicrofone(), []);
  // Reaplica o mudo quando o microfone (re)publica, ex.: depois de reconectar.
  useEffect(() => {
    definirMudo(mudo);
  }, [mudo, s.microfoneLigado, s.conexao]);

  if (s.conexao === "erro" && s.erro && SEM_LIVEKIT.test(s.erro)) return <SalaIndisponivel tema={tema} voltar={voltar} />;

  const naSala = s.conexao === "conectado" || s.conexao === "reconectando";
  const ocupado = naSala || s.conexao === "conectando";
  const legenda = !naSala
    ? null
    : s.agentePresente
      ? (AGENTE[s.estadoAgente ?? ""] ?? "o tutor está na sala")
      : "esperando o tutor entrar…";

  const sair = async () => {
    await s.sair();
    setMudo(false);
  };

  return (
    <div className="flex h-dvh flex-col bg-tutor-creme/40">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-2">
        <Link href={voltar} className="text-sm font-semibold text-tutor-azul-forte hover:underline">
          ← Voltar para a aula
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{tema}</p>
          <p className="text-xs text-muted-foreground">
            Sala própria · a mesma aula do Meet, direto no navegador{demo ? " · modo demo" : ""}
          </p>
        </div>
        <Link
          href={`${voltar}/redacao`}
          target="_blank"
          className="text-sm font-semibold text-tutor-azul-forte hover:underline"
        >
          Mandar redação
        </Link>
        <span className="selo bg-muted text-foreground" aria-live="polite">
          <span className={`size-2 rounded-full ${COR[s.conexao]}`} aria-hidden />
          {ROTULO[s.conexao]}
        </span>
      </header>

      <main className="flex min-h-0 flex-1 gap-4 p-4">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div
            ref={ref}
            className="flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto px-2 pb-6"
            data-caderno
            tabIndex={0}
            aria-label={`Caderno da aula, ${total} ${total === 1 ? "folha" : "folhas"}`}
            onWheel={largarAoVivo}
            onTouchMove={largarAoVivo}
            onKeyDown={(e) => { if (TECLAS_DE_ROLAGEM.has(e.key)) largarAoVivo(); }}
            onPointerDown={(e) => { if (e.target === e.currentTarget) largarAoVivo(); }} // barra de rolagem
          >
            {caderno.folhas.map((folha, i) => (
              <div key={i} ref={(el) => { folhas.current[i] = el; }}>
                <Folha folha={folha} numero={i + 1} escala={escala} emFoco={i === atual} />
              </div>
            ))}
            {naSala && total === 1 && caderno.folhas[0].elementos.length === 0 && (
              <p className="text-sm text-muted-foreground">O caderno está em branco. O que o tutor desenhar aparece aqui.</p>
            )}
          </div>
          {naSala && !aoVivo && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <Button className="pointer-events-auto shadow-md" onClick={() => setAoVivo(true)}>
                Seguir ao vivo · folha {atual + 1}
              </Button>
            </div>
          )}
          {!ocupado && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-[2px]">
              <div className="cartao max-w-sm p-6 text-center">
                <p className="font-semibold">{s.conexao === "erro" ? "A conexão falhou" : "Pronto para começar?"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {s.conexao === "erro"
                    ? (s.erro ?? "Não foi possível entrar na sala.")
                    : "Ao entrar, o navegador vai pedir o microfone. O tutor fala com você e desenha no quadro."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button onClick={() => void s.entrar()}>{s.conexao === "erro" ? "Tentar de novo" : "Entrar na sala"}</Button>
                  <Link href={voltar} className="inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold text-muted-foreground hover:bg-muted">
                    Voltar
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="flex w-56 shrink-0 flex-col items-center gap-3">
          <div className="cartao flex w-full flex-col items-center gap-2 p-3">
            <div className="flex size-40 items-center justify-center rounded-2xl bg-tutor-lilas-fundo">
              <MascoteSvg estado={s.estadoMascote} obterBoca={s.medirBoca} tamanho={150} />
            </div>
            <p className="min-h-5 text-center text-sm text-muted-foreground">{legenda ?? "fora da sala"}</p>
          </div>

          {s.erroMicrofone && (
            <p role="alert" className="w-full rounded-2xl bg-tutor-amarelo/40 p-3 text-xs">{s.erroMicrofone}</p>
          )}
          {s.audioBloqueado && (
            <Button variant="outline" className="w-full" onClick={() => void s.liberarAudio()}>
              Ativar o som do tutor
            </Button>
          )}

          {naSala && (
            <div className="flex w-full flex-col gap-2">
              <Button
                variant={mudo ? "default" : "outline"}
                className="w-full"
                disabled={!s.microfoneLigado}
                aria-pressed={mudo}
                onClick={() => setMudo((m) => !m)}
              >
                {mudo ? "✋ Levantar a mão (falar)" : "🎙️ Mutar microfone"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {!s.microfoneLigado ? "microfone desligado" : mudo ? "o tutor não está te ouvindo" : "o tutor está te ouvindo"}
              </p>
            </div>
          )}

          {ocupado && (
            <Button variant="destructive" className="mt-auto w-full" onClick={() => void sair()}>
              Sair da sala
            </Button>
          )}
        </aside>
      </main>
    </div>
  );
}

/** Sem LiveKit no servidor (token → 503 `livekit_nao_configurado`): estado claro, sem quebrar. */
export function SalaIndisponivel({ tema, voltar }: { tema: string; voltar: string }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 p-6" data-sala="indisponivel">
      <div className="cartao p-6">
        <span className="mb-3 block size-2.5 rounded-full bg-tutor-ambar" aria-hidden />
        <p className="text-lg font-semibold">Sala de voz indisponível</p>
        <p className="mt-1 text-sm text-muted-foreground">
          A sala própria de <strong>{tema}</strong> não está configurada neste servidor. Use o link do Meet da aula
          ou tente mais tarde.
        </p>
        <div className="mt-4">
          <Link href={voltar} className="inline-flex h-8 items-center rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground">
            Voltar para a aula
          </Link>
        </div>
      </div>
    </main>
  );
}
