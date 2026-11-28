"use client";

// "Conversar com a aula" (T17, spec 07): chat que pergunta ao tutor sobre a
// aula. Consome POST /api/aulas/<id>/conversa — a rota (T14) responde
// text/plain em streaming (ReadableStream UTF-8, sem SSE); aqui lemos
// response.body com TextDecoder e vamos appendando. Por tolerância,
// content-types text/event-stream e application/json também são
// normalizados. Entrada por texto ou por voz (BotaoMicrofone → /api/transcricao).

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { MessagesSquare, SendHorizontal, Square } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { BotaoMicrofone } from "./microfone";

type Papel = "user" | "assistant";

interface Mensagem {
  papel: Papel;
  conteudo: string;
  /** Resposta veio do fallback da rota (sem dados da aula / IA fora) ou de erro HTTP. */
  fallback?: boolean;
}

/** Negrito **assim** e itálico *assim* ou _assim_, como elementos React (nunca HTML do modelo). */
function renderInline(t: string): ReactNode {
  return t.split(/(\*\*[^*\n]+\*\*|\*[^\s*](?:[^*\n]*[^\s*])?\*|_[^_\n]+_)/g).map((p, i, partes) => {
    if (p.length > 4 && p.startsWith("**") && p.endsWith("**")) {
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    }
    if (p.length > 2 && p.startsWith("*") && p.endsWith("*")) return <em key={i}>{p.slice(1, -1)}</em>;
    // "_assim_" só é itálico solto no texto: nome_com_sublinhado fica como está.
    const colado = /[\p{L}\p{N}]$/u.test(partes[i - 1] ?? "") || /^[\p{L}\p{N}]/u.test(partes[i + 1] ?? "");
    if (p.length > 2 && p.startsWith("_") && p.endsWith("_") && !colado) return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
}

const ITEM_LISTA = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

/** Markdown simples do modelo: parágrafos, listas ("- ", "1. ") e títulos ("## ") viram elementos; o resto é texto. */
function renderMensagem(t: string): ReactNode {
  const blocos: ReactNode[] = [];
  let texto: string[] = [];
  let itens: string[] = [];
  let numerada = false;
  const fecharTexto = () => {
    const corpo = texto.join("\n").trim();
    if (corpo) blocos.push(<p key={blocos.length} className="whitespace-pre-wrap">{renderInline(corpo)}</p>);
    texto = [];
  };
  const fecharLista = () => {
    if (!itens.length) return;
    const filhos = itens.map((item, i) => <li key={i}>{renderInline(item)}</li>);
    blocos.push(
      numerada
        ? <ol key={blocos.length} className="flex list-decimal flex-col gap-1 pl-5">{filhos}</ol>
        : <ul key={blocos.length} className="flex list-disc flex-col gap-1 pl-5">{filhos}</ul>,
    );
    itens = [];
  };
  for (const linha of t.split("\n")) {
    const item = ITEM_LISTA.exec(linha);
    if (item) {
      fecharTexto();
      if (itens.length && numerada !== !!item[1]) fecharLista();
      numerada = !!item[1];
      itens.push(item[2]);
    } else if (itens.length && /^\s+\S/.test(linha)) {
      itens[itens.length - 1] += ` ${linha.trim()}`;
    } else if (!linha.trim()) {
      fecharTexto();
      fecharLista();
    } else {
      fecharLista();
      const titulo = /^#{1,6}\s+(.*)$/.exec(linha);
      texto.push(titulo ? `**${titulo[1].replace(/\*\*/g, "")}**` : linha);
    }
  }
  fecharTexto();
  fecharLista();
  return <div className="flex flex-col gap-2">{blocos}</div>;
}

/** Extrai texto de corpos JSON comuns ({texto|resposta|text|delta|content|message})
 *  e de chunks estilo OpenAI ({choices:[{delta:{content}}]}). */
function extrairTextoJson(dados: unknown): string {
  if (typeof dados === "string") return dados;
  if (!dados || typeof dados !== "object") return "";
  const o = dados as Record<string, unknown>;
  for (const k of ["texto", "resposta", "text", "delta", "content", "message", "answer"]) {
    const v = o[k];
    if (typeof v === "string" && v) return v;
  }
  if (Array.isArray(o.choices)) {
    const c = o.choices[0] as Record<string, unknown> | undefined;
    const delta = c?.delta as Record<string, unknown> | undefined;
    const msg = c?.message as Record<string, unknown> | undefined;
    const v = delta?.content ?? msg?.content;
    if (typeof v === "string") return v;
  }
  return "";
}

const SUGESTOES = [
  "O que foi o mais importante da aula?",
  "Explica de novo a parte mais difícil",
  "Onde eu travei durante a aula?",
];

export function ConversaAula({ aulaId }: { aulaId: string }) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [pergunta, setPergunta] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const emitiuRef = useRef(false);

  // Acompanha o fim da conversa a cada delta: rola só a caixa de mensagens
  // (nunca a página) e só depois que existe mensagem (não na montagem).
  useEffect(() => {
    const lista = listaRef.current;
    if (lista && mensagens.length > 0) lista.scrollTop = lista.scrollHeight;
  }, [mensagens, carregando]);

  // Cancela a geração se a tela fechar.
  useEffect(() => () => abortRef.current?.abort(), []);

  function appendUltima(trecho: string) {
    if (!trecho) return;
    emitiuRef.current = true;
    setMensagens((m) => {
      const ultima = m[m.length - 1];
      if (!ultima || ultima.papel !== "assistant") return m;
      return [...m.slice(0, -1), { ...ultima, conteudo: ultima.conteudo + trecho }];
    });
  }

  function marcarUltima(patch: Partial<Mensagem>) {
    setMensagens((m) => {
      const ultima = m[m.length - 1];
      if (!ultima || ultima.papel !== "assistant") return m;
      return [...m.slice(0, -1), { ...ultima, ...patch }];
    });
  }

  function removerUltimaSeVazia() {
    setMensagens((m) => {
      const ultima = m[m.length - 1];
      if (ultima?.papel === "assistant" && ultima.conteudo.trim() === "") {
        return m.slice(0, -1);
      }
      return m;
    });
  }

  /** text/plain: concatena os deltas UTF-8 conforme chegam. */
  async function lerTexto(resp: Response) {
    const body = resp.body;
    if (!body) {
      appendUltima(await resp.text());
      return;
    }
    const reader = body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      appendUltima(dec.decode(value, { stream: true }));
    }
    appendUltima(dec.decode());
  }

  /** text/event-stream, por tolerância: uma linha "data: …" por delta. */
  async function lerSSE(resp: Response) {
    const body = resp.body;
    if (!body) return;
    const reader = body.getReader();
    const dec = new TextDecoder();
    let buffer = "";
    const linha = (bruta: string) => {
      const l = bruta.trimEnd();
      if (!l.startsWith("data:")) return;
      const payload = l.slice(5).trimStart();
      if (!payload || payload === "[DONE]") return;
      let texto = payload;
      try {
        texto = extrairTextoJson(JSON.parse(payload)) || payload;
      } catch {
        /* data: com texto cru */
      }
      appendUltima(texto);
    };
    for (;;) {
      const { value, done } = await reader.read();
      buffer += dec.decode(value, { stream: !done });
      const partes = buffer.split("\n");
      buffer = partes.pop() ?? "";
      partes.forEach(linha);
      if (done) break;
    }
    if (buffer) linha(buffer);
  }

  function parar() {
    abortRef.current?.abort();
  }

  async function enviar(textoBruto?: string) {
    const texto = (textoBruto ?? pergunta).trim();
    if (!texto || carregando) return;
    setErro(null);
    setPergunta("");
    const historico = mensagens
      .slice(-30)
      .map(({ papel, conteudo }) => ({ papel, conteudo }));
    setMensagens((m) => [
      ...m,
      { papel: "user", conteudo: texto },
      { papel: "assistant", conteudo: "" },
    ]);
    setCarregando(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    emitiuRef.current = false;
    try {
      const resp = await fetch(`/api/aulas/${encodeURIComponent(aulaId)}/conversa`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pergunta: texto, historico }),
        signal: ctrl.signal,
      });
      const origem = resp.headers.get("x-conversa-origem");
      const tipo = resp.headers.get("content-type") ?? "";

      if (tipo.includes("text/event-stream")) {
        await lerSSE(resp);
      } else if (tipo.includes("application/json")) {
        appendUltima(extrairTextoJson(await resp.json().catch(() => null)));
      } else {
        await lerTexto(resp);
      }

      // Erros HTTP da rota também trazem texto legível para o aluno (T14):
      // já foi exibido; só marcamos a bolha como resposta automática.
      if (origem === "fallback" || !resp.ok) marcarUltima({ fallback: true });
      removerUltimaSeVazia();
      if (!resp.ok && !emitiuRef.current) {
        setErro(`O Sapio não respondeu (erro ${resp.status}). Tente de novo.`);
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") {
        // "Parar": mantém o que já chegou na bolha.
        removerUltimaSeVazia();
      } else {
        removerUltimaSeVazia();
        setErro("Não consegui falar com o Sapio agora. Tente de novo em alguns segundos.");
      }
    } finally {
      setCarregando(false);
      abortRef.current = null;
      areaRef.current?.focus({ preventScroll: true });
    }
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void enviar();
    }
  }

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    void enviar();
  }

  const ultimaPensando =
    carregando && mensagens[mensagens.length - 1]?.papel === "assistant";

  return (
    <section
      className="cartao flex flex-col gap-4 p-5"
      aria-label="Conversar com a aula"
    >
      <div className="flex items-center gap-3">
        <span className="grad-tutor flex size-10 shrink-0 items-center justify-center rounded-xl text-white" aria-hidden>
          <MessagesSquare className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-bold">Conversar com a aula</h2>
          <p className="text-xs text-muted-foreground">Digite ou fale a sua pergunta</p>
        </div>
      </div>

      {/* Lista de mensagens */}
      <div
        ref={listaRef}
        className="flex max-h-[28rem] min-h-24 flex-col gap-4 overflow-y-auto overscroll-contain pr-1"
        aria-live="polite"
      >
        {mensagens.length === 0 && (
          <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-tutor-azul/40 bg-tutor-lilas-fundo/40 p-4">
            <p className="text-sm text-muted-foreground">
              Pergunte qualquer coisa sobre esta aula — o Sapio responde citando
              o trecho e o instante em que foi falado.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGESTOES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPergunta(s)}
                  className="selo border border-tutor-azul/30 bg-card text-tutor-azul-forte transition-colors hover:bg-tutor-lilas"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {mensagens.map((m, i) => (
          <div
            key={i}
            className={`flex max-w-[85%] flex-col gap-1 ${
              m.papel === "user" ? "self-end items-end" : "self-start items-start"
            }`}
          >
            <p className="text-xs font-bold text-muted-foreground">
              {m.papel === "user" ? "Você" : "Sapio"}
            </p>
            <div
              className={`rounded-2xl px-3.5 py-2 text-sm ${
                m.papel === "user"
                  ? "rounded-br-md bg-primary text-primary-foreground"
                  : "rounded-bl-md border border-border bg-background"
              }`}
            >
              {m.conteudo ? (
                m.papel === "user" ? <p className="whitespace-pre-wrap">{m.conteudo}</p> : renderMensagem(m.conteudo)
              ) : ultimaPensando && i === mensagens.length - 1 ? (
                <span className="inline-flex items-center gap-1 py-0.5" role="status">
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:0.15s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:0.3s]" />
                </span>
              ) : null}
            </div>
            {m.fallback && (
              <p className="text-xs text-muted-foreground">resposta automática</p>
            )}
          </div>
        ))}
      </div>

      {erro && (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-tutor-rosa/25 px-3 py-2"
          role="alert"
        >
          <p className="text-sm text-destructive">{erro}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setErro(null)}
          >
            Ok
          </Button>
        </div>
      )}

      {/* Entrada: textarea + mic + enviar */}
      <form onSubmit={aoEnviar} className="flex flex-col gap-2">
        <textarea
          ref={areaRef}
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={aoTeclar}
          rows={2}
          maxLength={2000}
          placeholder="Pergunte sobre a aula… (Enter envia, Shift+Enter quebra linha)"
          className="campo h-auto resize-none py-2 disabled:opacity-50"
          disabled={carregando}
        />
        <div className="flex items-center justify-between gap-3">
          <BotaoMicrofone
            desabilitado={carregando}
            onTexto={(t) =>
              setPergunta((p) => (p.trim() ? `${p.trimEnd()} ${t}` : t))
            }
          />
          <div className="flex items-center gap-2">
            {carregando ? (
              <Button type="button" variant="outline" onClick={parar}>
                <Square /> Parar
              </Button>
            ) : null}
            <Button type="submit" disabled={!pergunta.trim() || carregando}>
              <SendHorizontal /> Perguntar
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}

export default ConversaAula;
