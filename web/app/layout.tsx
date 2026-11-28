import type { Metadata, Viewport } from "next";
import { Geist_Mono, Quicksand } from "next/font/google";
import "./globals.css";

// Quicksand: mesma família do Teachy — arredondada e amigável (web/DESIGN.md).
const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Sapio",
    template: "%s · Sapio",
  },
  applicationName: "Sapio",
  description:
    "Sapio, tutor digital de reforço escolar: marque a aula e aprenda por voz com um tutor de IA.",
};

export const viewport: Viewport = {
  themeColor: "#1C2735",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${quicksand.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
