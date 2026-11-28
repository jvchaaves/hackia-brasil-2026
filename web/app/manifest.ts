import type { MetadataRoute } from "next";

// Ícones de app: a coruja, que é a marca (public/mascote/; web/DESIGN.md, "Marca").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sápio",
    short_name: "Sápio",
    description: "Sápio, tutor digital de reforço escolar por voz.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF9E7",
    theme_color: "#1C2735",
    icons: [
      { src: "/mascote/mascote-64.png", sizes: "64x64", type: "image/png" },
      { src: "/mascote/mascote-256.png", sizes: "256x256", type: "image/png" },
      { src: "/mascote/mascote-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
