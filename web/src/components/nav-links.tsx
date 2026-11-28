"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import {
  CalendarPlus,
  ChartLine,
  House,
  ListChecks,
  PenLine,
  type LucideIcon,
} from "lucide-react";

// Links do site do aluno com o item atual destacado. "topo" no desktop,
// "inferior" é a barra de abas fixa do celular. O indicador do item ativo
// desliza do item da página anterior até o atual: cada página monta a sua
// Nav, então a última posição fica guardada no módulo.

type Item = { href: string; rotulo: string; curto: string; Icone: LucideIcon };

const ITENS: Item[] = [
  { href: "/", rotulo: "Início", curto: "Início", Icone: House },
  {
    href: "/marcar",
    rotulo: "Marcar aula",
    curto: "Marcar",
    Icone: CalendarPlus,
  },
  {
    href: "/minhas-aulas",
    rotulo: "Minhas aulas",
    curto: "Aulas",
    Icone: ListChecks,
  },
  { href: "/redacao", rotulo: "Redação", curto: "Redação", Icone: PenLine },
  {
    href: "/progresso",
    rotulo: "Meu progresso",
    curto: "Progresso",
    Icone: ChartLine,
  },
];

function ativo(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/minhas-aulas")
    return (
      pathname.startsWith("/minhas-aulas") || pathname.startsWith("/aulas")
    );
  return pathname.startsWith(href);
}

type Pos = { x: number; w: number };
let ultimoTopo: Pos | null = null;
let ultimoInferior: number | null = null;

/** Move `el` sem transição até `de` e, no quadro seguinte, anima até `para`. */
function deslizar(el: HTMLElement, de: string | null, para: string) {
  if (de && de !== para) {
    el.style.transition = "none";
    el.style.transform = de;
    void el.offsetWidth;
    el.style.transition = "";
  }
  el.style.transform = para;
}

export function NavLinks({ variante }: { variante: "topo" | "inferior" }) {
  const pathname = usePathname() ?? "/";
  const idx = ITENS.findIndex((i) => ativo(pathname, i.href));
  return variante === "topo" ? <Topo idx={idx} /> : <Inferior idx={idx} />;
}

function Topo({ idx }: { idx: number }) {
  const lista = useRef<HTMLUListElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const indicador = useRef<HTMLLIElement>(null);
  const sombra = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const ind = indicador.current;
    const ul = lista.current;
    if (!ind || !ul) return;
    const posicionar = (animar: boolean) => {
      const el = links.current[idx];
      if (!el) {
        ind.style.opacity = "0";
        ultimoTopo = null;
        return;
      }
      const alvo = { x: el.offsetLeft, w: el.offsetWidth };
      const de = animar && ultimoTopo ? ultimoTopo : null;
      ind.style.opacity = "1";
      ind.style.width = `${(de ?? alvo).w}px`;
      deslizar(
        ind,
        de ? `translateX(${de.x}px)` : null,
        `translateX(${alvo.x}px)`,
      );
      if (de) requestAnimationFrame(() => (ind.style.width = `${alvo.w}px`));
      else ind.style.width = `${alvo.w}px`;
      ultimoTopo = alvo;
    };
    posicionar(true);
    // A fonte pode carregar depois e mudar a largura dos itens.
    const obs = new ResizeObserver(() => posicionar(false));
    obs.observe(ul);
    return () => obs.disconnect();
  }, [idx]);

  const mostrarSombra = (el: HTMLAnchorElement) => {
    const s = sombra.current;
    if (!s) return;
    const visivel = s.style.opacity === "1";
    if (!visivel) s.style.transition = "opacity 150ms";
    s.style.width = `${el.offsetWidth}px`;
    s.style.transform = `translateX(${el.offsetLeft}px)`;
    s.style.opacity = "1";
    if (!visivel) requestAnimationFrame(() => (s.style.transition = ""));
  };

  return (
    <ul
      ref={lista}
      className="relative flex items-center gap-0.5"
      onPointerLeave={() =>
        sombra.current && (sombra.current.style.opacity = "0")
      }
    >
      <li
        ref={sombra}
        aria-hidden
        className="nav-pilula pointer-events-none absolute inset-y-0 left-0 rounded-full bg-foreground/[0.05] opacity-0"
      />
      <li
        ref={indicador}
        aria-hidden
        className="nav-pilula pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white shadow-[0_1px_2px_rgb(15_21_26/0.06),0_4px_12px_rgb(71_110_228/0.14)] ring-1 ring-tutor-lilas opacity-0"
      />
      {ITENS.map(({ href, rotulo, Icone }, i) => {
        const atual = i === idx;
        return (
          <li key={href}>
            <Link
              ref={(el) => {
                links.current[i] = el;
              }}
              href={href}
              aria-current={atual ? "page" : undefined}
              onPointerEnter={(e) => mostrarSombra(e.currentTarget)}
              className={`nav-item group/item relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none ${
                atual
                  ? "text-tutor-azul-forte"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icone
                className="size-4 transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/item:-translate-y-px group-hover/item:scale-110"
                aria-hidden
              />
              {rotulo}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Inferior({ idx }: { idx: number }) {
  const indicador = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const ind = indicador.current;
    if (!ind) return;
    if (idx < 0) {
      ind.style.opacity = "0";
      ultimoInferior = null;
      return;
    }
    ind.style.opacity = "1";
    deslizar(
      ind,
      ultimoInferior !== null ? `translateX(${ultimoInferior * 100}%)` : null,
      `translateX(${idx * 100}%)`,
    );
    ultimoInferior = idx;
  }, [idx]);

  return (
    <ul className="relative grid grid-cols-5">
      <li
        ref={indicador}
        aria-hidden
        className="nav-pilula pointer-events-none absolute top-1.5 left-0 flex w-1/5 justify-center opacity-0"
      >
        <span className="h-8 w-14 rounded-full bg-tutor-lilas-fundo ring-1 ring-tutor-lilas" />
      </li>
      {ITENS.map(({ href, rotulo, curto, Icone }, i) => {
        const atual = i === idx;
        return (
          <li key={href} className="relative">
            <Link
              href={href}
              aria-current={atual ? "page" : undefined}
              aria-label={rotulo}
              className={`group/aba flex flex-col items-center gap-0.5 px-1 pt-1.5 pb-1 text-[0.68rem] font-bold transition-colors duration-200 focus-visible:outline-none ${
                atual ? "text-tutor-azul-forte" : "text-muted-foreground"
              }`}
            >
              <span className="flex h-8 w-14 items-center justify-center rounded-full transition-transform duration-200 group-focus-visible/aba:ring-2 group-focus-visible/aba:ring-ring/50 group-active/aba:scale-90">
                <Icone
                  className={`size-5 transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] ${atual ? "-translate-y-px scale-110" : ""}`}
                  strokeWidth={atual ? 2.4 : 2}
                  aria-hidden
                />
              </span>
              {curto}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
