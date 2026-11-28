import Link from "next/link";
import { Suspense } from "react";
import { sessaoResponsavel } from "@/src/responsavel/acesso";
import { filhosDoResponsavel } from "@/src/responsavel/dados";
import { sairResponsavel } from "./acoes";

export default function PaginaResponsavel() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Área do responsável</h1>
      <Suspense fallback={<p>Buscando cadastro…</p>}>
        <Vinculos />
      </Suspense>
    </>
  );
}

async function Vinculos() {
  const responsavel = await sessaoResponsavel();
  if (!responsavel) {
    return <p>Envie <strong>acesso</strong> ao tutor no WhatsApp pelo número cadastrado na escola. Use o link recebido para entrar.</p>;
  }
  const filhos = await filhosDoResponsavel(responsavel);
  return (
    <>
      <h2 className="text-xl font-semibold">Alunos vinculados</h2>
      {filhos.length === 0
        ? <p>Peça à escola para vincular o aluno ao seu cadastro.</p>
        : <ul className="grid gap-3">
          {filhos.map(filho => (
            <li key={filho.id}><Link className="cartao block p-4 font-semibold" href={`/responsavel/${filho.id}`}>{filho.nome}</Link></li>
          ))}
        </ul>}
      <form action={sairResponsavel}><button className="underline" type="submit">Sair</button></form>
    </>
  );
}
