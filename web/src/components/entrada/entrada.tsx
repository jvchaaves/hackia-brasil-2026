import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Coruja } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";

// T48 · Telas de entrada (/entrar e /professor/entrar): a mesma casca para os
// dois públicos. À esquerda a marca e o que o produto faz; à direita o cartão
// com a lista de pessoas da demo. Só Server Components e CSS (web/DESIGN.md).

export interface Passo {
  rotulo: string;
  texto: string;
  Icone: LucideIcon;
  /** Classes de cor do ladrilho, ex.: "bg-tutor-lilas-fundo text-tutor-azul-forte". */
  cor: string;
}

export interface Porta {
  href: string;
  rotulo: string;
  Icone: LucideIcon;
}

export function TelaEntrada({
  descricao,
  titulo,
  texto,
  passos,
  rotuloPassos,
  children,
}: {
  /** Linha pequena sob o nome "Sapio". */
  descricao: string;
  /** Conteúdo do único `h1` da página. */
  titulo: ReactNode;
  texto: ReactNode;
  passos: Passo[];
  rotuloPassos: string;
  /** O cartão de entrada (`CartaoEntrada`). */
  children: ReactNode;
}) {
  return (
    <>
      <BannerDemo />
      <main
        id="conteudo"
        className="mx-auto grid w-full max-w-xl flex-1 grid-cols-1 content-center items-center gap-x-14 gap-y-7 px-5 py-8 sm:px-8 lg:max-w-6xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-y-8 lg:py-10"
      >
        <header className="flex flex-col gap-5 lg:self-end">
          <p className="flex items-center gap-3">
            <Coruja className="size-14 sm:size-16" />
            <span className="flex flex-col gap-1">
              <span className="text-3xl leading-none font-bold tracking-tight text-tinta sm:text-4xl">
                Sapio
              </span>
              <span className="text-sm leading-tight font-semibold text-muted-foreground">
                {descricao}
              </span>
            </span>
          </p>
          <div>
            <h1 className="text-[2rem] leading-[1.1] font-bold tracking-tight text-balance text-tinta sm:text-5xl">
              {titulo}
            </h1>
            <p className="mt-4 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
              {texto}
            </p>
          </div>
        </header>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {children}
        </div>

        <ol aria-label={rotuloPassos} className="flex flex-col gap-3.5 lg:self-start">
          {passos.map(({ rotulo, texto: frase, Icone, cor }) => (
            <li key={rotulo} className="flex items-start gap-3">
              <span className={`ladrilho size-10 ${cor}`} aria-hidden>
                <Icone className="size-5" />
              </span>
              <p className="min-w-0 text-[0.95rem] leading-snug text-muted-foreground lg:text-base lg:leading-snug">
                <strong className="block text-xs font-bold tracking-wider text-tinta uppercase">
                  {rotulo}
                </strong>
                {frase}
              </p>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}

/** Cartão da direita: título, aviso de demonstração, a lista e as outras portas. */
export function CartaoEntrada({
  titulo,
  texto,
  perguntaPortas,
  portas,
  children,
}: {
  titulo: string;
  texto: string;
  perguntaPortas: string;
  portas: Porta[];
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="entrada-titulo" className="relative">
      <span
        className="grad-tutor pointer-events-none absolute inset-0 rotate-2 rounded-[2rem] opacity-80"
        aria-hidden
      />
      <div className="cartao relative flex flex-col gap-4 rounded-3xl p-5 shadow-[0_12px_32px_rgb(39_58_120/0.14)] sm:p-7">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h2 id="entrada-titulo" className="text-xl font-bold tracking-tight text-tinta sm:text-2xl">
              {titulo}
            </h2>
            <span className="selo border border-tutor-ambar/50 bg-tutor-creme text-amber-800">
              Demonstração
            </span>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">{texto}</p>
        </div>

        {children}

        <nav
          aria-label="Outras entradas"
          className="flex flex-wrap items-center gap-2 border-t border-border pt-4"
        >
          <span className="w-full text-sm font-semibold text-muted-foreground">
            {perguntaPortas}
          </span>
          {portas.map(({ href, rotulo, Icone }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-border bg-background px-3 text-sm whitespace-nowrap font-semibold text-tinta transition-colors hover:border-tutor-azul/40 hover:bg-tutor-lilas-fundo hover:text-tutor-azul-forte focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Icone className="size-4 text-tutor-azul-forte" aria-hidden />
              {rotulo}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}

/**
 * Uma pessoa da lista: o cartão inteiro é o botão que envia o formulário.
 * `campo`/`valor` são o campo oculto que a ação de login espera.
 */
export function PessoaEntrada({
  acao,
  campo,
  valor,
  nome,
  detalhe,
  icone,
  selo,
}: {
  acao: (formData: FormData) => void | Promise<void>;
  campo: string;
  valor: string;
  nome: string;
  detalhe?: string | null;
  icone: ReactNode;
  selo?: string | null;
}) {
  return (
    <form action={acao}>
      <input type="hidden" name={campo} value={valor} />
      <button
        type="submit"
        className="cartao cartao-clicavel group flex min-h-[4.25rem] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left"
      >
        {icone}
        <span className="min-w-0 flex-1">
          <span className="block text-base leading-snug font-bold break-words text-tinta">{nome}</span>
          {detalhe ? (
            <span className="block text-sm break-words text-muted-foreground">{detalhe}</span>
          ) : null}
          {selo ? (
            <span className="selo mt-1 bg-tutor-teal-fundo text-teal-800">{selo}</span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-tutor-azul-forte">
          {/* Em tela muito estreita fica só a seta; o nome acessível continua "Entrar". */}
          <span className="max-[359px]:sr-only">Entrar</span>
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </button>
    </form>
  );
}

/** Avatar com a inicial, como o do menu da conta (decorativo: o nome vem ao lado). */
export function Inicial({ nome }: { nome: string }) {
  return (
    <span
      className="grad-tutor flex size-10 shrink-0 items-center justify-center rounded-full text-base font-bold text-white shadow-[0_2px_8px_rgb(71_110_228/0.3)]"
      aria-hidden
    >
      {nome.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Carregando do cartão: esqueleto no formato da lista, com a coruja. */
export function ListaCarregando({ texto, linhas = 2 }: { texto: string; linhas?: number }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esqueleto h-[4.25rem] rounded-2xl" />
      ))}
      <p className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
        <span className="coruja-pensando inline-flex">
          <Coruja className="size-8" />
        </span>
        {texto}
      </p>
    </div>
  );
}
