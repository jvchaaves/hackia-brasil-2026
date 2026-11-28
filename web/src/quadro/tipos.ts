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
  | Base<"seta", ConteudoSeta>
  | Base<"destaque", ConteudoDestaque>;

export type TipoElemento = Elemento["tipo"];

export interface Roteiro { passos: string[]; atual: number }
export interface PreferenciasQuadro { menos_estimulo?: boolean; texto_ampliado?: boolean }

interface Envelope { v?: 1; seq?: number }

export type EventoQuadro = Envelope &
  (
    | { tipo: "desenhar"; elementos: Elemento[] }
    | { tipo: "limpar_quadro" }
    | { tipo: "destacar"; id: string; estilo?: EstiloDestaque }
    | { tipo: "remover"; ids: string[] }
    | { tipo: "roteiro"; passos: string[]; atual: number }
    | { tipo: "preferencias"; preferencias: PreferenciasQuadro }
    | {
        tipo: "estado_completo";
        elementos: Elemento[];
        roteiro?: Roteiro | null;
        preferencias?: PreferenciasQuadro;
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
