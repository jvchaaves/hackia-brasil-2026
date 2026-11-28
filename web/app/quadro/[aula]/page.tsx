import { Suspense } from "react";
import { classesFontes } from "../../../src/quadro/fontes";
import { TelaQuadro } from "../../../src/quadro/TelaQuadro";

// /quadro/<aula> e /quadro/teste (spec 05). A tela é cliente; o Suspense é exigido pelo cacheComponents.
// As fontes do quadro entram aqui (componente servidor) como variáveis CSS herdadas pelo <Quadro>.
export default function PaginaQuadro() {
  return (
    <div className={classesFontes}>
      <Suspense fallback={null}>
        <TelaQuadro />
      </Suspense>
    </div>
  );
}
