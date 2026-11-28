"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ChartLine,
  ChevronDown,
  ListChecks,
  LogOut,
  PenLine,
} from "lucide-react";
import { sairAluno } from "@/src/lib/acoes";

// Avatar com menu (disclosure): nome, atalhos e sair. Fecha com Esc, clique
// fora ou troca de página; Esc devolve o foco ao botão.
export function MenuUsuario({
  nome,
  serie,
}: {
  nome: string;
  serie?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname();
  const [rota, setRota] = useState(pathname);
  if (rota !== pathname) {
    setRota(pathname);
    setAberto(false);
  }
  const inicial = nome.trim().charAt(0).toUpperCase();
  const primeiro = nome.trim().split(/\s+/)[0];

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberto(false);
        botao.current?.focus();
      }
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  const item =
    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-tutor-lilas-fundo hover:text-tutor-azul-forte focus-visible:bg-tutor-lilas-fundo focus-visible:outline-none";

  return (
    <div ref={raiz} className="relative">
      <button
        ref={botao}
        type="button"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={`Conta de ${nome}`}
        onClick={() => setAberto((v) => !v)}
        className="group/avatar flex items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none aria-expanded:bg-foreground/[0.05]"
      >
        <span className="grad-tutor flex size-8 items-center justify-center rounded-full text-sm font-bold text-white shadow-[0_2px_8px_rgb(71_110_228/0.35)] ring-2 ring-white transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/avatar:scale-105">
          {inicial}
        </span>
        <span className="hidden text-sm font-semibold lg:inline">
          {primeiro}
        </span>
        <ChevronDown
          className="size-3.5 text-muted-foreground transition-transform duration-200 group-aria-expanded/avatar:rotate-180"
          aria-hidden
        />
      </button>
      <div
        id={id}
        inert={!aberto}
        className={`absolute top-[calc(100%+0.6rem)] right-0 z-40 w-64 origin-top-right rounded-2xl border border-border bg-card/95 p-1.5 shadow-[0_2px_4px_rgb(15_21_26/0.04),0_16px_40px_rgb(15_21_26/0.14)] backdrop-blur-xl transition-[opacity,transform,visibility] duration-200 ease-out ${
          aberto
            ? "visible scale-100 opacity-100"
            : "invisible -translate-y-1 scale-95 opacity-0"
        }`}
      >
        <div className="flex items-center gap-3 rounded-xl bg-tutor-lilas-fundo/70 px-3 py-2.5">
          <span className="grad-tutor flex size-10 shrink-0 items-center justify-center rounded-full text-base font-bold text-white">
            {inicial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{nome}</p>
            <p className="text-xs text-muted-foreground">
              {serie ?? "Estudante"}
            </p>
          </div>
        </div>
        <nav aria-label="Conta" className="mt-1.5 flex flex-col">
          <Link href="/progresso" className={item}>
            <ChartLine className="size-4 text-tutor-azul" aria-hidden /> Meu
            progresso
          </Link>
          <Link href="/minhas-aulas" className={item}>
            <ListChecks className="size-4 text-tutor-azul" aria-hidden /> Minhas
            aulas
          </Link>
          <Link href="/redacao" className={item}>
            <PenLine className="size-4 text-tutor-azul" aria-hidden /> Redação
          </Link>
        </nav>
        <div className="my-1.5 h-px bg-border" />
        <form action={sairAluno}>
          <button
            type="submit"
            className={`${item} w-full text-red-700 hover:bg-red-500/10 hover:text-red-700 focus-visible:bg-red-500/10`}
          >
            <LogOut className="size-4" aria-hidden /> Sair
          </button>
        </form>
      </div>
    </div>
  );
}
