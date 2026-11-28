import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Área do responsável",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function LayoutResponsavel({ children }: Readonly<{ children: React.ReactNode }>) {
  return <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">{children}</main>;
}
