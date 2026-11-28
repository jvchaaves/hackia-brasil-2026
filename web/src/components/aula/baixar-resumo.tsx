"use client";

import { useState } from "react";
import { Download, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { baixarArquivo, capturarDeIframe, capturarJpeg } from "./capturar-imagem";

// D25 · "Baixar imagem do resumo": JPEG 1080×1350 gerado no navegador (nada vai a servidor).
// No cartão, captura o cartão da página. No caderno, abre o cartão num iframe fora da tela.
// Reserva: se o navegador não desenhar o SVG, a impressão do cartão (window.print) continua valendo.

const MEDIDAS = { largura: 1080, altura: 1350 };

export function BotaoBaixarResumo({ aulaId, nomeArquivo }: { aulaId: string; nomeArquivo: string }) {
  const [estado, setEstado] = useState<"parado" | "gerando" | "erro">("parado");
  const [erro, setErro] = useState("");

  async function baixar() {
    setEstado("gerando");
    setErro("");
    try {
      const aqui = document.querySelector<HTMLElement>("[data-cartao-resumo]");
      const blob = aqui
        ? await capturarJpeg(aqui, MEDIDAS)
        : await capturarDeIframe(`/aulas/${encodeURIComponent(aulaId)}/resumo-imagem?embutido=1`, MEDIDAS);
      baixarArquivo(blob, nomeArquivo);
      setEstado("parado");
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setEstado("erro");
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 print:hidden" data-resumo-ferramentas>
      <Button type="button" size="lg" variant="outline" onClick={baixar} disabled={estado === "gerando"} data-baixar-resumo>
        {estado === "gerando" ? <LoaderCircle className="animate-spin" aria-hidden /> : <Download aria-hidden />}
        {estado === "gerando" ? "Gerando imagem…" : "Baixar imagem do resumo"}
      </Button>
      {estado === "erro" ? (
        <p role="alert" className="text-sm text-destructive">
          Não deu para gerar a imagem ({erro}).{" "}
          <a className="font-semibold underline" href={`/aulas/${encodeURIComponent(aulaId)}/resumo-imagem`} onClick={(e) => {
            if (document.querySelector("[data-cartao-resumo]")) {
              e.preventDefault();
              window.print();
            }
          }}>
            <Printer className="inline size-4" aria-hidden /> Abrir o cartão para imprimir ou salvar
          </a>
        </p>
      ) : null}
    </div>
  );
}
