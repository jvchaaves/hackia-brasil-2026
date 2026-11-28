import { Button } from "@/src/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Tutor digital</h1>
      <p className="max-w-md text-muted-foreground">
        Reforço escolar com tutor por voz na chamada e acompanhamento depois da
        aula. Site em construção.
      </p>
      <Button disabled>Marcar aula (em breve)</Button>
    </main>
  );
}
