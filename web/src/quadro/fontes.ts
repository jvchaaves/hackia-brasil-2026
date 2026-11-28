import { Caveat, Patrick_Hand, STIX_Two_Text } from "next/font/google";

// Letra de quem escreve no quadro: Caveat (títulos, traço solto) + Patrick Hand (corpo, a mais
// legível das manuscritas em tela pequena). Fórmulas e números em STIX Two (serifada matemática).
// next/font baixa no build e serve do próprio site: o bot do Recall não depende do Google Fonts.
// Importar SÓ de componente servidor (page/layout): a regra turbopack "*.css" do next.config quebra o
// next/font dentro de componente cliente. Quem usar <Quadro> põe `classesFontes` num ancestral.

export const fonteTitulo = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--qd-fonte-titulo", display: "block" });
export const fonteMao = Patrick_Hand({ subsets: ["latin"], weight: "400", variable: "--qd-fonte-mao", display: "block" });
export const fonteMat = STIX_Two_Text({ subsets: ["latin"], style: ["normal", "italic"], variable: "--qd-fonte-mat", display: "block" });

export const classesFontes = `${fonteTitulo.variable} ${fonteMao.variable} ${fonteMat.variable}`;
