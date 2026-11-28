"use client";

// V19 · Formulário do envio: digitar/colar OU arquivo (foto, PDF, .txt) →
// texto lido para conferir e editar → tema da proposta → POST {tema, texto}.
// A leitura automática pode errar: texto vindo de foto/PDF só sai depois que o
// aluno marca que conferiu. O tema nunca é adivinhado.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileUp, Keyboard, LoaderCircle, Send } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Aviso } from "@/src/components/estado";
import { MAX_CARACTERES_REDACAO, MAX_CARACTERES_TEMA, normalizarParagrafos } from "@/src/redacao/extrair-aula";
import {
  ROTULO_ORIGEM,
  TIPOS_ACEITOS,
  avisoDaFonte,
  conferirArquivoLocal,
  corpoDoEnvio,
  interpretarEnvio,
  interpretarExtracao,
  mensagemDeRede,
  pendencias,
  type Enviado,
  type Extraido,
  type FalhaTela,
} from "@/src/redacao/extrair-aula-tela";

const PRAZO_MS = 170_000;

type Leitura = { fase: "parado" } | { fase: "lendo"; nome: string } | { fase: "lido"; info: Extraido; nome: string } | { fase: "erro"; falha: FalhaTela };
type Envio = { fase: "editando" } | { fase: "enviando" } | { fase: "erro"; falha: FalhaTela } | { fase: "enviado"; resultado: Enviado };

async function lerJson(resp: Response): Promise<unknown> {
  return resp.json().catch(() => null);
}

export function EnviarRedacao({ aulaId }: { aulaId: string }) {
  const [origem, setOrigem] = useState<"digitar" | "arquivo">("digitar");
  const [tema, setTema] = useState("");
  const [texto, setTexto] = useState("");
  const [veioDeLeitura, setVeioDeLeitura] = useState(false);
  const [conferido, setConferido] = useState(false);
  const [leitura, setLeitura] = useState<Leitura>({ fase: "parado" });
  const [envio, setEnvio] = useState<Envio>({ fase: "editando" });
  const [segundos, setSegundos] = useState(0);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const leituraAtual = useRef<AbortController | null>(null);

  const ocupado = leitura.fase === "lendo" || envio.fase === "enviando";
  useEffect(() => {
    if (!ocupado) return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [ocupado]);
  useEffect(
    () => () => {
      leituraAtual.current?.abort();
      leituraAtual.current = null;
    },
    [],
  );

  const base = `/api/aulas/${encodeURIComponent(aulaId)}/redacao`;
  const faltam = pendencias({ tema, texto, veioDeLeitura, conferido });
  const nParagrafos = normalizarParagrafos(texto).length;

  async function lerArquivo(arquivo: File | undefined) {
    if (arquivoRef.current) arquivoRef.current.value = ""; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    const local = conferirArquivoLocal(arquivo);
    if (local) {
      setLeitura({ fase: "erro", falha: { tipo: "erro", mensagem: local } });
      return;
    }
    leituraAtual.current?.abort();
    const controle = new AbortController();
    leituraAtual.current = controle;
    setSegundos(0);
    setLeitura({ fase: "lendo", nome: arquivo.name });
    let estourou = false;
    const prazo = setTimeout(() => {
      estourou = true;
      controle.abort();
    }, PRAZO_MS);
    try {
      const form = new FormData();
      form.append("arquivo", arquivo);
      const resp = await fetch(`${base}/extrair`, { method: "POST", body: form, signal: controle.signal });
      const r = interpretarExtracao(resp.status, await lerJson(resp));
      if (leituraAtual.current !== controle) return; // outro arquivo foi escolhido no meio
      if (r.tipo === "erro") {
        setLeitura({ fase: "erro", falha: r });
        return;
      }
      setTexto(r.texto);
      setVeioDeLeitura(r.origem !== "texto");
      setConferido(false);
      setLeitura({ fase: "lido", info: r, nome: arquivo.name });
    } catch (e) {
      if (leituraAtual.current !== controle) return; // trocou de arquivo ou saiu da página
      const erro = estourou ? Object.assign(new Error("prazo"), { name: "TimeoutError" }) : e;
      setLeitura({ fase: "erro", falha: { tipo: "erro", mensagem: mensagemDeRede(erro, "ler") } });
    } finally {
      clearTimeout(prazo);
    }
  }

  async function enviar() {
    if (faltam.length > 0 || envio.fase === "enviando") return;
    setSegundos(0);
    setEnvio({ fase: "enviando" });
    try {
      const resp = await fetch(base, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpoDoEnvio({ tema, texto })),
        signal: AbortSignal.timeout(PRAZO_MS),
      });
      const r = interpretarEnvio(resp.status, await lerJson(resp));
      setEnvio(r.tipo === "ok" ? { fase: "enviado", resultado: r } : { fase: "erro", falha: r });
    } catch (e) {
      setEnvio({ fase: "erro", falha: { tipo: "erro", mensagem: mensagemDeRede(e, "enviar") } });
    }
  }

  if (envio.fase === "enviado") {
    const { resultado } = envio;
    const aviso = avisoDaFonte(resultado.fonte);
    return (
      <section className="cartao flex flex-col gap-4 p-5" aria-live="polite">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-tutor-teal-forte" aria-hidden />
          <div>
            <h2 className="text-lg font-bold">Redação enviada</h2>
            <p className="text-sm text-muted-foreground">
              {resultado.entregue
                ? "O tutor já recebeu. Volte para a chamada: ele vai mostrar trechos dela no quadro."
                : "Ficou guardada, mas o aviso não chegou na chamada agora. Diga ao tutor, em voz alta, que você enviou a redação."}
            </p>
          </div>
        </div>
        {!resultado.entregue ? <Aviso titulo="O tutor ainda não foi avisado" detalhe="A chamada pode ter caído ou o tutor ainda não entrou na sala." /> : null}
        {aviso ? <Aviso titulo={aviso.titulo} detalhe={aviso.detalhe} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEnvio({ fase: "editando" })}>
            Enviar uma nova versão
          </Button>
          <Button variant="ghost" asChild>
            <Link href={`/aulas/${encodeURIComponent(aulaId)}`}>Voltar para a aula</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="cartao flex flex-col gap-6 p-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Como mandar a redação">
        <Button variant={origem === "digitar" ? "default" : "outline"} size="sm" aria-pressed={origem === "digitar"} onClick={() => setOrigem("digitar")} disabled={ocupado}>
          <Keyboard aria-hidden /> Digitar ou colar
        </Button>
        <Button variant={origem === "arquivo" ? "default" : "outline"} size="sm" aria-pressed={origem === "arquivo"} onClick={() => setOrigem("arquivo")} disabled={ocupado}>
          <FileUp aria-hidden /> Foto, PDF ou .txt
        </Button>
      </div>

      {origem === "arquivo" ? (
        <div className="flex flex-col gap-2">
          <input ref={arquivoRef} type="file" accept={TIPOS_ACEITOS} className="hidden" onChange={(e) => void lerArquivo(e.target.files?.[0])} />
          <button
            type="button"
            disabled={ocupado}
            onClick={() => arquivoRef.current?.click()}
            className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-tutor-azul/40 bg-tutor-lilas-fundo/40 p-6 text-center transition-colors hover:border-tutor-azul hover:bg-tutor-lilas-fundo focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60"
          >
            <FileUp className="size-7 text-tutor-azul" aria-hidden />
            <span className="text-sm font-semibold text-tutor-azul-forte">
              {leitura.fase === "lido" ? `Trocar arquivo (${leitura.nome})` : "Escolher a foto, o PDF ou o .txt da redação"}
            </span>
            <span className="text-xs text-muted-foreground">Até 3 MB. Foto nítida, folha inteira, boa luz.</span>
          </button>
          {leitura.fase === "lendo" ? (
            <p role="status" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Lendo {leitura.nome}… {segundos}s
            </p>
          ) : null}
          {leitura.fase === "erro" ? (
            <div role="alert" className="rounded-xl border border-destructive/40 bg-tutor-rosa/25 p-3 text-sm">
              <p className="font-medium">{leitura.falha.mensagem}</p>
              {leitura.falha.sessao ? <Link href="/entrar" className="font-semibold underline">Entrar de novo</Link> : null}
              <p className="mt-1 text-muted-foreground">Você também pode digitar ou colar o texto.</p>
            </div>
          ) : null}
          {leitura.fase === "lido" && leitura.info.origem !== "texto" ? (
            <Aviso
              titulo={`Texto lido da ${ROTULO_ORIGEM[leitura.info.origem]}: confira com o seu original`}
              detalhe={
                leitura.info.ilegiveis > 0
                  ? `${leitura.info.ilegiveis} trecho(s) ficaram como [ilegível]. Troque pelo que você escreveu.`
                  : "A leitura automática pode trocar palavras. Corrija o que estiver diferente do papel."
              }
            />
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="texto-redacao" className="text-sm font-semibold">
          Texto da redação
        </label>
        <textarea
          id="texto-redacao"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            if (envio.fase === "erro") setEnvio({ fase: "editando" });
          }}
          rows={14}
          maxLength={MAX_CARACTERES_REDACAO + 500}
          disabled={leitura.fase === "lendo" || envio.fase === "enviando"}
          placeholder="Cole ou escreva aqui. Deixe uma linha em branco entre os parágrafos."
          className="campo h-auto py-2 leading-relaxed"
        />
        <p className="text-xs text-muted-foreground">
          {nParagrafos} parágrafo{nParagrafos === 1 ? "" : "s"} · {texto.trim().length} caracteres
        </p>
        {veioDeLeitura ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={conferido} onChange={(e) => setConferido(e.target.checked)} />
            Conferi o texto com a minha redação e corrigi o que a leitura errou.
          </label>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="tema-redacao" className="text-sm font-semibold">
          Tema da proposta
        </label>
        <input
          id="tema-redacao"
          type="text"
          value={tema}
          onChange={(e) => setTema(e.target.value)}
          maxLength={MAX_CARACTERES_TEMA}
          disabled={envio.fase === "enviando"}
          placeholder="Copie o tema que está na folha da proposta"
          className="campo"
        />
      </div>

      {faltam.length > 0 && (texto.trim() || tema.trim()) ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground" aria-live="polite">
          {faltam.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}

      {envio.fase === "erro" ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-tutor-rosa/25 p-4 text-sm">
          <p className="font-medium">Não deu para enviar agora.</p>
          <p className="mt-1 text-muted-foreground">{envio.falha.mensagem}</p>
          {envio.falha.sessao ? <Link href="/entrar" className="font-semibold underline">Entrar de novo</Link> : null}
        </div>
      ) : null}

      {envio.fase === "enviando" ? (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> Enviando e corrigindo… {segundos}s
          <span className="font-normal text-muted-foreground">(pode levar até 2 minutos; enquanto isso, conte ao tutor qual é a sua tese)</span>
        </p>
      ) : (
        <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => void enviar()} disabled={faltam.length > 0 || leitura.fase === "lendo"}>
          <Send aria-hidden /> {envio.fase === "erro" ? "Tentar enviar de novo" : "Enviar para o tutor"}
        </Button>
      )}
    </section>
  );
}
