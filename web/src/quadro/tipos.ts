// Contrato dos eventos do quadro: D08 (desenhar, limpar_quadro, destacar; tópico "quadro", reliable).
// Extensões propostas ao João (D15): area/conteudo por tipo, seq, remover, roteiro, preferencias, estado_completo.

export type Area =
  | "topo"
  | "sup_esq"
  | "sup_centro"
  | "sup_dir"
  | "inf_esq"
  | "inf_centro"
  | "inf_dir"
  | "esquerda" // coluna esquerda inteira (sup_esq + inf_esq)
  | "centro"
  | "direita"
  | "superior" // linha de cima inteira (sup_esq + sup_centro + sup_dir)
  | "inferior";

export type EstiloDestaque = "circulo" | "caixa" | "sublinhado";

export interface ConteudoTitulo { texto: string }
export interface ConteudoTexto { texto?: string; itens?: string[] }
export interface ConteudoFormula { tex: string; legenda?: string }
export interface PontoGrafico { x: number; y: number; rotulo?: string }
export interface ConteudoGraficoFuncao {
  expressao: string; // "x^2 - 4", aceita "y = ..."
  x?: [number, number];
  y?: [number, number];
  pontos?: PontoGrafico[];
  rotulo?: string;
}
export interface NoDiagrama { id: string; texto: string }
export interface LigacaoDiagrama { de: string; para: string; rotulo?: string }
export interface ConteudoDiagrama {
  forma: "fluxo" | "ciclo" | "mapa";
  nos: NoDiagrama[];
  ligacoes?: LigacaoDiagrama[]; // omitido: liga em sequência (fluxo/ciclo) ou do centro (mapa)
}
export type PecaFigura = "celula" | "cromossomo" | "triangulo" | "atomo" | "fracao";
export interface ConteudoFigura {
  peca: PecaFigura;
  rotulos?: Record<string, string>;
  legenda?: string;
  partes?: number; // fracao
  pintadas?: number; // fracao
}
/** Ilustração contextual (caderno, V18): formas simples em coordenadas 0..100, validadas em estado.ts. */
export type CorIlustracao = "tinta" | "azul" | "verde" | "vermelho" | "amarelo" | "rosa";
interface TracoIlustracao { cor?: CorIlustracao; preenchimento?: CorIlustracao }
export type FormaIlustracao =
  | ({ tipo: "linha"; pontos: [number, number][]; fechada?: boolean } & TracoIlustracao)
  | ({ tipo: "caminho"; d: string } & TracoIlustracao)
  | ({ tipo: "circulo"; x: number; y: number; r: number } & TracoIlustracao)
  | { tipo: "rotulo"; x: number; y: number; texto: string };
export interface ConteudoIlustracao {
  descricao: string;
  formas?: FormaIlustracao[];
  /** SVG rico do desenhista, já como árvore segura (web/src/quadro/svg-seguro.ts). */
  svg?: import("./svg-seguro").NoSvg;
}
export interface ConteudoSeta { de: string; para: string; rotulo?: string }
export interface ConteudoDestaque { alvo: string; estilo?: EstiloDestaque }

interface Base<T extends string, C> { id: string; tipo: T; conteudo: C; area?: Area }

export type Elemento =
  | Base<"titulo", ConteudoTitulo>
  | Base<"texto", ConteudoTexto>
  | Base<"formula", ConteudoFormula>
  | Base<"grafico_funcao", ConteudoGraficoFuncao>
  | Base<"diagrama", ConteudoDiagrama>
  | Base<"figura", ConteudoFigura>
  | Base<"ilustracao", ConteudoIlustracao>
  | Base<"seta", ConteudoSeta>
  | Base<"destaque", ConteudoDestaque>;

export type TipoElemento = Elemento["tipo"];

export interface Roteiro { passos: string[]; atual: number }
export interface PreferenciasQuadro { menos_estimulo?: boolean; texto_ampliado?: boolean }

interface Envelope { v?: 1; seq?: number }

export type EventoQuadro = Envelope &
  (
    | {
        tipo: "desenhar";
        elementos: Elemento[];
        /** Pacote de reposição da folha N (1-based): entra nessa folha e nunca abre outra. Sem ele: última folha. */
        pagina?: number;
      }
    | { tipo: "limpar_quadro" }
    | { tipo: "destacar"; id: string; estilo?: EstiloDestaque }
    | { tipo: "remover"; ids: string[] }
    | { tipo: "roteiro"; passos: string[]; atual: number }
    | { tipo: "preferencias"; preferencias: PreferenciasQuadro }
    | { tipo: "focar_pagina"; pagina: number } // 1-based (caderno, V18)
    | { tipo: "visao_geral"; de: number; ate: number } // afasta a câmera e mostra as folhas de..ate juntas (1-based)
    | {
        tipo: "estado_completo";
        elementos: Elemento[];
        roteiro?: Roteiro | null;
        preferencias?: PreferenciasQuadro;
        /** Folha que estes elementos formam (1-based). Só a folha ativa; o histórico não vem junto. */
        pagina?: number;
      }
  );

/** Elemento já posicionado no quadro. */
export interface ElementoNoQuadro {
  elemento: Elemento;
  area: Area | null; // null para seta/destaque (camada por cima)
  ordem: number; // contador de chegada, para remover o mais antigo
}

export interface EstadoQuadro {
  elementos: ElementoNoQuadro[];
  roteiro: Roteiro | null;
  preferencias: PreferenciasQuadro;
  ultimoSeq: number;
  contador: number;
}

/** Caderno da aula (V18): folhas em ordem, nenhuma é apagada. `atual` (0-based) é a folha em foco e a que recebe desenhos. */
export interface EstadoCaderno {
  folhas: EstadoQuadro[];
  atual: number;
  ultimoSeq: number;
  /** Visão geral ligada: índices 0-based [de, ate] das folhas mostradas juntas. Qualquer outro evento desliga. */
  geral?: [number, number] | null;
}
