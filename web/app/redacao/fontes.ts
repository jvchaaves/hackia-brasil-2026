import { Caveat, Kalam, Patrick_Hand } from "next/font/google";

// Letras da folha de redação (T35). Self-hosted no build pelo next/font.
export const caveat = Caveat({
  subsets: ["latin", "latin-ext"],
  weight: ["500"],
  display: "swap",
});
export const kalam = Kalam({
  subsets: ["latin", "latin-ext"],
  weight: ["400"],
  display: "swap",
});
export const patrick = Patrick_Hand({
  subsets: ["latin", "latin-ext"],
  weight: ["400"],
  display: "swap",
});
