import type { MetadataRoute } from "next";

// Ícones de app da marca (public/marca/, gerados pelo kit da logo; web/DESIGN.md, "Marca").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sápio",
    short_name: "Sápio",
    description: "Tutor digital de reforço escolar por voz.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF6EA",
    theme_color: "#1C2735",
    icons: [
      { src: "/marca/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/marca/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/marca/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
