"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Sun,
  Sunrise,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import "./marcar.css";

// Passo 3 do Marcar (T45): calendário + horário. Envia os mesmos campos de antes
// para /api/agendar: `dia` (dd/mm/aaaa) e `hora` (hh:mm, 24h), horário de Brasília.

export type AulaMarcada = { dia: string; hora: string; tema: string };

const FUSO = "America/Sao_Paulo";
const OFFSET_BRT_H = 3; // Brasília é UTC−3 o ano todo (sem horário de verão desde 2019).
const MESES_A_FRENTE = 3;
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const SEMANA_LONGA = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];
const HORAS = Array.from({ length: 24 }, (_, i) => i);
const MINUTOS = Array.from({ length: 60 }, (_, i) => i); // a API aceita qualquer minuto
const GRUPOS_CHIPS = [
  { rotulo: "Manhã", icone: Sunrise, de: 7, ate: 12 },
  { rotulo: "Tarde", icone: Sun, de: 12, ate: 18 },
  { rotulo: "Noite", icone: Moon, de: 18, ate: 23 },
] as const;

const fmtMes = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const fmtLongo = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const fmtCurto = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const doisDig = (n: number) => String(n).padStart(2, "0");
/** Dia do calendário como "aaaa-mm-dd" a partir de um Date em UTC. */
const chave = (d: Date) => d.toISOString().slice(0, 10);
const deChave = (k: string) => new Date(`${k}T00:00:00Z`);
const somarDias = (k: string, n: number) =>
  chave(new Date(deChave(k).getTime() + n * 864e5));
const inicioMes = (k: string) => `${k.slice(0, 7)}-01`;
const somarMeses = (k: string, n: number) => {
  const d = deChave(k);
  return chave(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
};

function agoraEmBrasilia(agora: number) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(agora))
      .map((x) => [x.type, x.value]),
  );
  return { hoje: `${p.year}-${p.month}-${p.day}` };
}

/** Instante (ms) de um dia + hora de Brasília. */
function instante(dia: string, h: number, m: number) {
  const d = deChave(dia);
  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    h + OFFSET_BRT_H,
    m,
  );
}

export function SeletorHorario({
  disciplinaId,
  tema,
  agora,
  marcadas,
  rodape,
}: {
  disciplinaId: string;
  tema: string;
  agora: number;
  marcadas: AulaMarcada[];
  rodape: ReactNode;
}) {
  const { hoje } = useMemo(() => agoraEmBrasilia(agora), [agora]);
  const [dia, setDia] = useState<string | null>(null);
  const [hora, setHora] = useState(15);
  const [minuto, setMinuto] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const calendario = useRef<HTMLDivElement>(null);
  const idErro = useId();
  const idOutro = useId();

  const porDia = useMemo(() => {
    const m = new Map<string, AulaMarcada[]>();
    for (const a of marcadas) m.set(a.dia, [...(m.get(a.dia) ?? []), a]);
    return m;
  }, [marcadas]);

  const passou = (d: string, h: number, m: number) =>
    instante(d, h, m) <= agora;
  const conflito = dia
    ? porDia
        .get(dia)
        ?.find((a) => a.hora === `${doisDig(hora)}:${doisDig(minuto)}`)
    : undefined;

  const escolherHora = (h: number, m: number) => {
    setHora(h);
    setMinuto(m);
    setErro(null);
  };

  return (
    <form
      action="/api/agendar"
      method="post"
      noValidate
      aria-describedby={erro ? idErro : undefined}
      onSubmit={(e) => {
        const msg = !dia
          ? "Escolha o dia da aula no calendário."
          : passou(dia, hora, minuto)
            ? "Esse horário já passou. Escolha um horário no futuro."
            : conflito
              ? "Você já tem uma aula nesse horário. Escolha outro."
              : null;
        if (msg) {
          e.preventDefault();
          setErro(msg);
          if (!dia)
            calendario.current
              ?.querySelector<HTMLButtonElement>("[tabindex='0']")
              ?.focus();
          return;
        }
        setEnviando(true);
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="disciplina_id" value={disciplinaId} />
      <input type="hidden" name="tema" value={tema} />
      <input
        type="hidden"
        name="dia"
        value={dia ? dia.split("-").reverse().join("/") : ""}
      />
      <input
        type="hidden"
        name="hora"
        value={`${doisDig(hora)}:${doisDig(minuto)}`}
      />

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div ref={calendario} className="cartao surgir p-4 sm:p-5">
          <Calendario
            hoje={hoje}
            dia={dia}
            porDia={porDia}
            aoEscolher={(d) => {
              setDia(d);
              setErro(null);
            }}
          />
        </div>

        <div
          className="cartao surgir flex flex-col gap-3 p-4 sm:p-5"
          style={{ animationDelay: "60ms" }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Clock className="size-4 text-tutor-azul" aria-hidden /> Horário
            </h3>
            <span
              className="selo bg-tutor-lilas-fundo font-mono text-tutor-azul-forte tabular-nums"
              aria-hidden
            >
              {doisDig(hora)}:{doisDig(minuto)}
            </span>
          </div>

          {/* Celular: roda estilo iPhone. Desktop: chips de horário. */}
          <div className="md:hidden">
            <div className="mc-roda" role="group" aria-label="Horário da aula">
              <Roda
                rotulo="Hora"
                valores={HORAS}
                valor={hora}
                aoMudar={(h) => {
                  setHora(h);
                  setErro(null);
                }}
              />
              <span className="mc-dois-pontos" aria-hidden>
                :
              </span>
              <Roda
                rotulo="Minuto"
                valores={MINUTOS}
                valor={minuto}
                aoMudar={(m) => {
                  setMinuto(m);
                  setErro(null);
                }}
              />
              <span className="mc-faixa" aria-hidden />
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Gire para escolher hora e minuto
            </p>
          </div>

          <div className="hidden flex-col gap-3 md:flex">
            {GRUPOS_CHIPS.map((g) => (
              <fieldset key={g.rotulo} className="flex flex-col gap-1.5">
                <legend className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                  <g.icone className="size-3.5" aria-hidden /> {g.rotulo}
                </legend>
                <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-5">
                  {Array.from({ length: (g.ate - g.de) * 2 }, (_, i) => {
                    const h = g.de + Math.floor(i / 2);
                    const m = i % 2 ? 30 : 0;
                    const rotulo = `${doisDig(h)}:${doisDig(m)}`;
                    const ativo = h === hora && m === minuto;
                    const off = dia ? passou(dia, h, m) : false;
                    const ocupado = dia
                      ? porDia.get(dia)?.some((a) => a.hora === rotulo)
                      : false;
                    return (
                      <button
                        key={rotulo}
                        type="button"
                        aria-pressed={ativo}
                        disabled={off}
                        title={
                          ocupado ? "Você já tem aula nesse horário" : undefined
                        }
                        onClick={() => escolherHora(h, m)}
                        className={`mc-chip ${ativo ? "mc-chip-ativo" : ""} ${ocupado ? "mc-chip-ocupado" : ""}`}
                      >
                        {rotulo}
                        {ocupado ? (
                          <span className="sr-only"> (já tem aula)</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              Outro horário
              <input
                key={`${hora}:${minuto}`}
                type="text"
                inputMode="numeric"
                placeholder="hh:mm"
                defaultValue={`${doisDig(hora)}:${doisDig(minuto)}`}
                aria-describedby={idOutro}
                onBlur={(e) => {
                  const m = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(
                    e.currentTarget.value.trim(),
                  );
                  if (m) escolherHora(Number(m[1]), Number(m[2]));
                  else
                    e.currentTarget.value = `${doisDig(hora)}:${doisDig(minuto)}`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                className="campo h-9 w-24 text-center text-sm tabular-nums"
              />
              <span id={idOutro} className="font-normal">
                24h, qualquer minuto
              </span>
            </label>
          </div>
        </div>
      </div>

      <Resumo
        dia={dia}
        hora={hora}
        minuto={minuto}
        marcadasNoDia={dia ? (porDia.get(dia) ?? []) : []}
      />

      {erro ? (
        <p
          id={idErro}
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-semibold text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden /> {erro}
        </p>
      ) : null}

      {rodape}

      <Button
        type="submit"
        size="lg"
        disabled={enviando}
        className="w-full sm:w-auto sm:self-start"
      >
        <CalendarCheck aria-hidden />{" "}
        {enviando ? "Marcando…" : "Confirmar aula"}
      </Button>
    </form>
  );
}

function Resumo({
  dia,
  hora,
  minuto,
  marcadasNoDia,
}: {
  dia: string | null;
  hora: number;
  minuto: number;
  marcadasNoDia: AulaMarcada[];
}) {
  return (
    <div
      className="flex flex-col gap-1 rounded-2xl border border-tutor-azul/20 bg-tutor-lilas-fundo/60 p-4"
      aria-live="polite"
    >
      <p className="text-xs font-bold tracking-wider text-tutor-azul-forte uppercase">
        Sua aula
      </p>
      {dia ? (
        <p className="text-lg font-bold first-letter:uppercase">
          {fmtLongo.format(deChave(dia))}, às{" "}
          <span className="tabular-nums">
            {doisDig(hora)}:{doisDig(minuto)}
          </span>
        </p>
      ) : (
        <p className="text-base font-semibold text-muted-foreground">
          Escolha um dia no calendário
        </p>
      )}
      {marcadasNoDia.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Nesse dia você já tem:{" "}
          {marcadasNoDia.map((a) => `${a.hora} · ${a.tema}`).join("; ")}
        </p>
      ) : null}
    </div>
  );
}

function Calendario({
  hoje,
  dia,
  porDia,
  aoEscolher,
}: {
  hoje: string;
  dia: string | null;
  porDia: Map<string, AulaMarcada[]>;
  aoEscolher: (d: string) => void;
}) {
  const [mes, setMes] = useState(() => inicioMes(hoje));
  const [foco, setFoco] = useState(hoje);
  const grade = useRef<HTMLDivElement>(null);
  const moverFoco = useRef(false);
  const idTitulo = useId();
  const limite = somarMeses(inicioMes(hoje), MESES_A_FRENTE);
  const ultimoDia = somarDias(somarMeses(limite, 1), -1);

  const dias = useMemo(() => {
    const ini = deChave(mes);
    const antes = ini.getUTCDay();
    const total = new Date(
      Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const celulas: (string | null)[] = Array(antes).fill(null);
    for (let i = 0; i < total; i++) celulas.push(somarDias(mes, i));
    while (celulas.length % 7) celulas.push(null);
    return celulas;
  }, [mes]);

  useEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    grade.current
      ?.querySelector<HTMLButtonElement>(`[data-dia="${foco}"]`)
      ?.focus();
  }, [foco, mes]);

  const irPara = (d: string) => {
    const alvo = d < hoje ? hoje : d > ultimoDia ? ultimoDia : d;
    moverFoco.current = true;
    setFoco(alvo);
    if (inicioMes(alvo) !== mes) setMes(inicioMes(alvo));
  };

  const teclas = (e: KeyboardEvent<HTMLButtonElement>, d: string) => {
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const wd = deChave(d).getUTCDay();
    if (e.key in delta) irPara(somarDias(d, delta[e.key]));
    else if (e.key === "Home") irPara(somarDias(d, -wd));
    else if (e.key === "End") irPara(somarDias(d, 6 - wd));
    else if (e.key === "PageUp")
      irPara(somarMeses(d, -1).slice(0, 8) + d.slice(8));
    else if (e.key === "PageDown")
      irPara(somarMeses(d, 1).slice(0, 8) + d.slice(8));
    else return;
    e.preventDefault();
  };

  const focoNoMes =
    inicioMes(foco) === mes
      ? foco
      : mes < inicioMes(hoje)
        ? hoje
        : mes === inicioMes(hoje)
          ? hoje
          : mes;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3
          id={idTitulo}
          className="text-sm font-bold first-letter:uppercase"
          aria-live="polite"
        >
          {fmtMes.format(deChave(mes))}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            className="mc-seta"
            aria-label="Mês anterior"
            disabled={mes <= inicioMes(hoje)}
            onClick={() => setMes(somarMeses(mes, -1))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="mc-seta"
            aria-label="Próximo mês"
            disabled={mes >= limite}
            onClick={() => setMes(somarMeses(mes, 1))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div
        role="grid"
        aria-labelledby={idTitulo}
        ref={grade}
        className="flex flex-col gap-1"
      >
        <div role="row" className="grid grid-cols-7 gap-1">
          {SEMANA.map((s, i) => (
            <span
              key={i}
              role="columnheader"
              aria-label={SEMANA_LONGA[i]}
              className="py-1 text-center text-[11px] font-bold text-muted-foreground"
            >
              {s}
            </span>
          ))}
        </div>
        {Array.from({ length: dias.length / 7 }, (_, r) => (
          <div role="row" key={r} className="grid grid-cols-7 gap-1">
            {dias.slice(r * 7, r * 7 + 7).map((d, i) => {
              if (!d)
                return (
                  <span
                    key={i}
                    role="gridcell"
                    aria-hidden
                    className="aspect-square"
                  />
                );
              const passado = d < hoje || d > ultimoDia;
              const escolhido = d === dia;
              const ehHoje = d === hoje;
              const aulas = porDia.get(d)?.length ?? 0;
              const rotulo = `${fmtLongo.format(deChave(d))}${ehHoje ? ", hoje" : ""}${
                aulas
                  ? `, ${aulas} aula${aulas > 1 ? "s" : ""} marcada${aulas > 1 ? "s" : ""}`
                  : ""
              }`;
              return (
                <span key={d} role="gridcell" aria-selected={escolhido}>
                  <button
                    type="button"
                    data-dia={d}
                    tabIndex={d === focoNoMes ? 0 : -1}
                    aria-label={rotulo}
                    aria-disabled={passado || undefined}
                    aria-pressed={escolhido}
                    onClick={() => {
                      if (passado) return;
                      setFoco(d);
                      aoEscolher(d);
                    }}
                    onKeyDown={(e) => teclas(e, d)}
                    className={`mc-dia ${escolhido ? "mc-dia-escolhido" : ""} ${ehHoje ? "mc-dia-hoje" : ""}`}
                  >
                    <span className="tabular-nums">{Number(d.slice(8))}</span>
                    {aulas ? <span className="mc-ponto" aria-hidden /> : null}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full ring-2 ring-tutor-azul ring-inset"
            aria-hidden
          />{" "}
          Hoje
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-primary" aria-hidden />{" "}
          Escolhido
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-tutor-teal" aria-hidden />{" "}
          Aula marcada
        </span>
        <span className="ml-auto hidden sm:inline">
          Setas do teclado mudam o dia
        </span>
      </div>
      {dia ? (
        <p className="sr-only" aria-live="polite">
          Dia escolhido: {fmtCurto.format(deChave(dia))}
        </p>
      ) : null}
    </div>
  );
}

const ITEM = 40; // altura de cada item da roda (px), igual ao CSS

function Roda({
  rotulo,
  valores,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valores: number[];
  valor: number;
  aoMudar: (v: number) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [central, setCentral] = useState(valores.indexOf(valor));
  const idx = valores.indexOf(valor);

  const rolarPara = useCallback((i: number, suave: boolean) => {
    const el = caixa.current;
    if (!el) return;
    const reduzir = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollTo({
      top: i * ITEM,
      behavior: suave && !reduzir ? "smooth" : "auto",
    });
  }, []);

  useLayoutEffect(() => {
    const el = caixa.current;
    if (el && Math.round(el.scrollTop / ITEM) !== idx) rolarPara(idx, false);
    // só no primeiro render; depois a roda segue o dedo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aoRolar = () => {
    const el = caixa.current;
    if (!el) return;
    const i = Math.max(
      0,
      Math.min(valores.length - 1, Math.round(el.scrollTop / ITEM)),
    );
    setCentral(i);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => aoMudar(valores[i]), 90);
  };

  const mudarPor = (passo: number) => {
    const i = Math.max(0, Math.min(valores.length - 1, idx + passo));
    aoMudar(valores[i]);
    setCentral(i);
    rolarPara(i, true);
  };

  return (
    <div
      ref={caixa}
      role="spinbutton"
      tabIndex={0}
      aria-label={rotulo}
      aria-valuemin={valores[0]}
      aria-valuemax={valores[valores.length - 1]}
      aria-valuenow={valor}
      aria-valuetext={`${doisDig(valor)} ${rotulo === "Hora" ? "horas" : "minutos"}`}
      onScroll={aoRolar}
      onKeyDown={(e) => {
        const passos: Record<string, number> = {
          ArrowUp: -1,
          ArrowDown: 1,
          PageUp: -5,
          PageDown: 5,
        };
        if (e.key in passos) mudarPor(passos[e.key]);
        else if (e.key === "Home") mudarPor(-idx);
        else if (e.key === "End") mudarPor(valores.length - 1 - idx);
        else return;
        e.preventDefault();
      }}
      className="mc-coluna"
    >
      {valores.map((v, i) => (
        <button
          key={v}
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => {
            aoMudar(v);
            setCentral(i);
            rolarPara(i, true);
          }}
          className={`mc-item ${i === central ? "mc-item-central" : ""}`}
        >
          {doisDig(v)}
        </button>
      ))}
    </div>
  );
}
