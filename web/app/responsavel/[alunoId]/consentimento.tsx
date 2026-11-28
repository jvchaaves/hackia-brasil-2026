import Link from "next/link";
import { Button } from "@/src/components/ui/button";
import { horarioEscola } from "@/src/whatsapp/triagem";
import { salvarConsentimento } from "../acoes";

type Filho = { id: string; nome: string };
type Registro = { url: string; data: string; efetivo: boolean };

function Termo() {
  return (
    <div className="grid gap-3">
      <section className="cartao space-y-2 p-5">
        <h2 className="text-xl font-bold">Uso, gravação e transcrição</h2>
        <p>O Tutor digital usa IA para dar aulas de reforço por chamada. A voz é processada durante a aula e as falas podem ser convertidas em texto para consulta e preparação dos materiais.</p>
      </section>
      <section className="cartao space-y-2 p-5">
        <h2 className="text-xl font-bold">Quem pode acessar</h2>
        <p>O aluno e os responsáveis autorizados podem ver os materiais. A escola recebe avisos de segurança.</p>
        <p>OpenAI e Anthropic processam voz ou texto para responder e preparar materiais. ElevenLabs gera a voz do tutor. Recall e LiveKit operam a chamada. TutorIA é usado na correção de redações.</p>
      </section>
      <section className="cartao space-y-2 p-5">
        <h2 className="text-xl font-bold">Por quanto tempo e como revogar</h2>
        <p>As transcrições ficam disponíveis enquanto houver autorização válida. Você pode revogar pelo site ou iniciar a confirmação pelo WhatsApp enviando “cancelar” ao tutor.</p>
      </section>
    </div>
  );
}

export function Consentimento({ filho, url }: { filho: Filho; url: string }) {
  return (
    <>
      <div className="space-y-2">
        <p className="titulo-secao">Autorização</p>
        <h1 className="text-3xl font-bold">Autorize as aulas de reforço de {filho.nome}</h1>
        <p>Confira como os dados da aula são usados antes de autorizar.</p>
      </div>
      <Termo />
      <form action={salvarConsentimento} className="space-y-4">
        <input type="hidden" name="aluno_id" value={filho.id} />
        <label className="cartao flex items-start gap-3 border-tutor-ambar bg-tutor-creme p-5">
          <input className="mt-1 size-5 shrink-0 accent-primary" type="checkbox" name="confirmar" value="sim" required />
          <span>Autorizo o uso do tutor, a gravação e a transcrição das aulas de {filho.nome} para fins de estudo.</span>
        </label>
        <Button type="submit" className="w-full" name="acao" value="aceitar">Autorizar</Button>
        <Button asChild variant="outline" className="w-full"><Link href={`${url}?painel=resumo`}>Agora não</Link></Button>
      </form>
    </>
  );
}

export function Confirmacao({ nome, url, data, efetivo }: Registro & { nome: string }) {
  return (
    <section className="space-y-5 text-center">
      <div className="cartao space-y-3 bg-accent p-6">
        <h1 className="text-3xl font-bold">Autorização registrada</h1>
        <p>{efetivo
          ? `As autorizações exigidas estão válidas. ${nome} já pode marcar aulas de reforço.`
          : "Sua autorização foi registrada. O agendamento será liberado quando a escola também autorizar."}</p>
      </div>
      <div className="cartao p-5">
        <h2 className="font-bold">Comprovante de autorização</h2>
        <p>{nome} · {horarioEscola.format(new Date(data))}</p>
        <p>Uso do tutor, gravação da aula e transcrição em texto.</p>
      </div>
      <Button asChild className="w-full"><Link href={url}>Ir para o painel</Link></Button>
      <Link href={`${url}?painel=autorizacao`} className="font-semibold text-primary underline">Gerenciar autorização</Link>
    </section>
  );
}

export function Gerenciar({ filho, url, data, efetivo }: Registro & { filho: Filho }) {
  return (
    <>
      <Link href={url} className="text-sm font-semibold underline">Voltar ao painel</Link>
      <h1 className="text-3xl font-bold">Gerenciar autorização</h1>
      <section className="cartao space-y-3 p-5">
        <h2 className="text-xl font-bold">{filho.nome}</h2>
        <p className="rounded-xl bg-accent p-3">Autorização registrada em {horarioEscola.format(new Date(data))}.</p>
        {!efetivo && <p>O agendamento aguarda a autorização da escola.</p>}
        <p>Você autorizou o uso do tutor, a gravação da aula e a transcrição em texto.</p>
        <details>
          <summary className="cursor-pointer py-2 font-semibold text-primary underline">Reler o termo completo</summary>
          <Termo />
        </details>
      </section>
      <details className="cartao space-y-3 p-5">
        <summary className="cursor-pointer font-bold text-destructive">Revogar autorização</summary>
        <p>Sem autorização válida, as aulas futuras serão canceladas, as transcrições serão apagadas e o histórico de presença será mantido.</p>
        <form action={salvarConsentimento} className="flex flex-wrap gap-3">
          <input type="hidden" name="aluno_id" value={filho.id} />
          <Button type="submit" variant="destructive" name="acao" value="revogar">Confirmar revogação</Button>
          <Button asChild variant="outline"><Link href={url}>Voltar ao painel</Link></Button>
        </form>
      </details>
    </>
  );
}
