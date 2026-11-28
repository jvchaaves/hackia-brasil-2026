import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Área do responsável",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function LayoutResponsavel({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xl font-bold">Tutor digital</span>
        <span className="selo bg-secondary text-primary">Responsável</span>
      </header>
      {children}
    </main>
  );
}
