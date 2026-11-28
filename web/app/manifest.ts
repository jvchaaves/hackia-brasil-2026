import type { MetadataRoute } from "next";

// Ícones de app: o "s" da marca com o ponto urucum (public/marca/; web/DESIGN.md, "Marca").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sapio",
    short_name: "Sapio",
    description: "Sapio, tutor digital de reforço escolar por voz.",
    start_url: "/",
    display: "standalone",
    background_color: "#1C2735",
    theme_color: "#1C2735",
    icons: [
      { src: "/marca/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/marca/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/marca/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
