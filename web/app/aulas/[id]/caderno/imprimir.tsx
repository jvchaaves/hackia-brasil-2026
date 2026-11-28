"use client";

import { Printer } from "lucide-react";
import { Button } from "@/src/components/ui/button";

/** Impressão do navegador: "Salvar como PDF" sai daqui, sem enviar nada a servidor algum. */
export function BotaoImprimir() {
  return (
    <Button type="button" size="lg" onClick={() => window.print()}>
      <Printer aria-hidden /> Imprimir ou salvar PDF
    </Button>
  );
}
