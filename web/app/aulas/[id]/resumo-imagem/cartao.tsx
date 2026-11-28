import type { CSSProperties } from "react";
import type { TopicoCartao } from "@/src/components/aula/resumo-imagem";
import { CORUJA_DATA_URL } from "@/src/mascote/coruja-dataurl";
import { ALTURA, LARGURA } from "@/src/quadro/estado";
import { classesFontes } from "@/src/quadro/fontes";
import { Quadro } from "@/src/quadro/Quadro";
import type { EstadoQuadro } from "@/src/quadro/tipos";

/** Tamanho do cartão (D25): post vertical 4:5, o formato que o WhatsApp mostra inteiro. */
export const CARTAO_LARGURA = 1080;
export const CARTAO_ALTURA = 1350;

/** Largura de cada miniatura conforme quantas cabem na linha de 952 px (1080 − 2 × 64). */
const LARGURA_MINI: Record<number, number> = { 1: 560, 2: 466, 3: 304 };

export interface DadosCartao {
  titulo: string;
  materia: string | null;
  data: string;
  topicos: TopicoCartao[];
  folhas: { estado: EstadoQuadro; numero: number }[];
  tarefa: { rotulo: string; texto: string } | null;
  link: string;
}

/** O cartão em si. Sem nome, nota ou acerto: só o que a aula ensinou (vai para o WhatsApp). */
export function CartaoResumo({ dados }: { dados: DadosCartao }) {
  const { titulo, materia, data, topicos, folhas, tarefa, link } = dados;
  const largura = LARGURA_MINI[folhas.length] ?? LARGURA_MINI[3];
  const escala = largura / LARGURA;
  const meta = [materia, data].filter(Boolean).join(" · ");

  return (
    // As variáveis das fontes do quadro ficam no próprio cartão: a captura clona só ele (mais <html>/<body>).
    <article className={`rs-cartao ${classesFontes}`} data-cartao-resumo aria-label={`Resumo da aula: ${titulo}`}>
      <div className="rs-capa">
        <div className="rs-topo">
          <Marca />
          <span className="rs-selo">Resumo da aula</span>
        </div>
        {meta ? <p className="rs-meta">{meta}</p> : null}
        <h1 className="rs-titulo">{titulo}</h1>
      </div>

      <div className="rs-corpo">
        <section>
          <h2 className="rs-rotulo">O que vimos</h2>
          {topicos.length ? (
            <ol className="rs-topicos">
              {topicos.map((t, i) => (
                <li key={i} className="rs-topico">
                  <span className="rs-num">{i + 1}</span>
                  <div className="min-w-0">
                    <span className="rs-topico-titulo">{t.titulo}</span>
                    {t.descricao ? <p className="rs-topico-desc">{t.descricao}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rs-sem-topicos">Os tópicos da aula estão no caderno completo.</p>
          )}
        </section>

        {folhas.length ? (
          <section>
            <h2 className="rs-rotulo">No quadro</h2>
            <div className="rs-folhas">
              {folhas.map(({ estado, numero }) => (
                <figure key={numero} className="rs-folha">
                  <div className="rs-mini" style={{ width: largura, height: Math.round(ALTURA * escala) }}>
                    <div className="rs-mini-escala" style={{ transform: `scale(${escala})` } as CSSProperties}>
                      <Quadro estado={estado} />
                    </div>
                  </div>
                  <figcaption>Folha {numero}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}

        {tarefa ? (
          <section className="rs-tarefa">
            <h2 className="rs-rotulo">{tarefa.rotulo}</h2>
            <p className="rs-tarefa-texto">{tarefa.texto}</p>
          </section>
        ) : null}
      </div>

      <footer className="rs-rodape">
        Caderno completo em <strong>{link}</strong>
      </footer>
    </article>
  );
}

/** Coruja no círculo + "Sapio". A coruja vai como data: URL: o JPEG (foreignObject) não busca imagem fora dele. */
function Marca() {
  return (
    <span className="rs-marca">
      <span className="rs-coruja">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL embutida, precisa sair na captura */}
        <img src={CORUJA_DATA_URL} alt="" width={80} height={80} />
      </span>
      <span className="rs-nome">Sapio</span>
    </span>
  );
}

/** Mesmo tamanho do cartão, sem dado nenhum: o worker vê `data-cartao-estado` e não envia. */
export function CartaoEstado({ estado, titulo, detalhe }: { estado: "negado" | "erro"; titulo: string; detalhe?: string }) {
  return (
    <article className="rs-cartao rs-estado" data-cartao-estado={estado}>
      <Marca />
      <h1>{titulo}</h1>
      {detalhe ? <p>{detalhe}</p> : null}
    </article>
  );
}
