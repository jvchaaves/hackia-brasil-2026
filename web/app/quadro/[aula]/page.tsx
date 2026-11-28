import { Suspense } from "react";
import { TelaQuadro } from "../../../src/quadro/TelaQuadro";

// /quadro/<aula> e /quadro/teste (spec 05). A tela é cliente; o Suspense é exigido pelo cacheComponents.
export default function PaginaQuadro() {
  return (
    <Suspense fallback={null}>
      <TelaQuadro />
    </Suspense>
  );
}
