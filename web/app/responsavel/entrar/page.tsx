import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { entrarResponsavel } from "../acoes";

type Props = { searchParams: Promise<{ token?: string; erro?: string }> };

export default function Entrar({ searchParams }: Props) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Entrar como responsável</h1>
      <Suspense fallback={<p>Verificando link…</p>}><Convite searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Convite({ searchParams }: Props) {
  const { token, erro } = await searchParams;
  if (erro || !token) {
    return <p>Este link expirou ou já foi usado. <Link className="underline" href="/responsavel">Veja como pedir um novo link.</Link></p>;
  }
  return (
    <form action={entrarResponsavel} className="space-y-4">
      <p>Confirme para abrir a área do responsável. O link só pode ser usado uma vez.</p>
      <input type="hidden" name="token" value={token} />
      <Button type="submit">Entrar</Button>
    </form>
  );
}
