import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Coruja } from "@/src/components/estado";

export const metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <Coruja className="size-24" />
      <div className="space-y-1">
        <p className="titulo-secao">Erro 404</p>
        <h1 className="text-2xl font-bold tracking-tight text-balance text-tinta">
          Essa página <span className="risco-urucum">sumiu</span> do caderno
        </h1>
        <p className="text-sm text-muted-foreground">
          O link pode estar errado ou a aula não é sua. Volte ao início e o Sapio
          te mostra o caminho.
        </p>
      </div>
      <Button asChild>
        <Link href="/">
          <ArrowLeft aria-hidden /> Voltar ao início
        </Link>
      </Button>
    </main>
  );
}
