import { Suspense } from "react";
import { TelaTutor } from "../../../src/mascote/TelaTutor";

// /tutor/<aula> e /tutor/teste (spec 09). A tela é cliente; o Suspense é exigido pelo cacheComponents.
export default function PaginaTutor() {
  return (
    <Suspense fallback={null}>
      <TelaTutor />
    </Suspense>
  );
}
