"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarPlus,
  ChartLine,
  House,
  ListChecks,
  PenLine,
  type LucideIcon,
} from "lucide-react";

// Links do site do aluno com o item atual destacado. "topo" no desktop,
// "inferior" é a barra de abas fixa do celular.

type Item = { href: string; rotulo: string; curto: string; Icone: LucideIcon };

const ITENS: Item[] = [
  { href: "/", rotulo: "Início", curto: "Início", Icone: House },
  { href: "/marcar", rotulo: "Marcar aula", curto: "Marcar", Icone: CalendarPlus },
  { href: "/minhas-aulas", rotulo: "Minhas aulas", curto: "Aulas", Icone: ListChecks },
  { href: "/redacao", rotulo: "Redação", curto: "Redação", Icone: PenLine },
  { href: "/progresso", rotulo: "Meu progresso", curto: "Progresso", Icone: ChartLine },
];

function ativo(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/minhas-aulas")
    return pathname.startsWith("/minhas-aulas") || pathname.startsWith("/aulas");
  return pathname.startsWith(href);
}

export function NavLinks({ variante }: { variante: "topo" | "inferior" }) {
  const pathname = usePathname() ?? "/";

  if (variante === "topo") {
    return (
      <ul className="flex items-center gap-1">
        {ITENS.map(({ href, rotulo, Icone }) => {
          const atual = ativo(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={atual ? "page" : undefined}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  atual
                    ? "bg-tutor-lilas-fundo text-tutor-azul-forte"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icone className="size-4" aria-hidden />
                {rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-5">
      {ITENS.map(({ href, rotulo, curto, Icone }) => {
        const atual = ativo(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={atual ? "page" : undefined}
              aria-label={rotulo}
              className={`flex flex-col items-center gap-0.5 px-1 pt-2 pb-1.5 text-[0.7rem] font-bold transition-colors ${
                atual ? "text-tutor-azul-forte" : "text-muted-foreground"
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  atual ? "bg-tutor-lilas-fundo" : ""
                }`}
              >
                <Icone className="size-5" aria-hidden />
              </span>
              {curto}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
