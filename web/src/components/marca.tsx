// Logo Sapio (palavra) em SVG inline: vai igual para a página e para o cartão do resumo,
// cuja captura (foreignObject) não busca arquivo externo. As letras seguem `currentColor`;
// o acento é urucum por padrão. Mestres e ícones em `public/marca/` (web/DESIGN.md, "Marca").

export const URUCUM = "#EA6A2F";

const LETRAS =
  "M80.77 86.07 A40 33 0 1 0 48 138 A20 13 0 1 1 31.62 158.46 A10 10 0 0 0 15.23 169.93 A40 33 0 1 0 48 118 A20 13 0 1 1 64.38 97.54 A10 10 0 0 0 80.77 86.07 Z M158 72 A56 56 0 0 1 214 128 A56 56 0 0 1 158 184 A56 56 0 0 1 102 128 A56 56 0 0 1 158 72 Z M158 92 A36 36 0 0 0 122 128 A36 36 0 0 0 158 164 A36 36 0 0 0 194 128 A36 36 0 0 0 158 92 Z M194 82 A10 10 0 0 1 214 82 V174 A10 10 0 0 1 194 174 Z M292 72 A56 56 0 0 1 348 128 A56 56 0 0 1 292 184 A56 56 0 0 1 236 128 A56 56 0 0 1 292 72 Z M292 92 A36 36 0 0 0 256 128 A36 36 0 0 0 292 164 A36 36 0 0 0 328 128 A36 36 0 0 0 292 92 Z M236 82 A10 10 0 0 1 256 82 V232 A10 10 0 0 1 236 232 Z M368 82 A10 10 0 0 1 388 82 V174 A10 10 0 0 1 368 174 Z M378 31 A13 13 0 0 1 391 44 A13 13 0 0 1 378 57 A13 13 0 0 1 365 44 A13 13 0 0 1 378 31 Z M464 72 A56 56 0 0 1 520 128 A56 56 0 0 1 464 184 A56 56 0 0 1 408 128 A56 56 0 0 1 464 72 Z M464 92 A36 36 0 0 0 428 128 A36 36 0 0 0 464 164 A36 36 0 0 0 500 128 A36 36 0 0 0 464 92 Z";

const ACENTO =
  "M157 59.2 L186.09 42.4 A15 15 0 1 0 165.6 21.91 L148.8 51 A6 6 0 0 0 157 59.2 Z";

/** A palavra "sapio". Altura pelo `className` (ex.: `h-8 w-auto`); a largura segue a proporção. */
export function Marca({
  className,
  style,
  acento = URUCUM,
  titulo = "Sapio",
}: {
  className?: string;
  style?: React.CSSProperties;
  acento?: string;
  /** `null` quando o texto ao lado (ou o link) já diz o nome: o SVG fica decorativo. */
  titulo?: string | null;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="6 12 516 232"
      className={className}
      style={style}
      fill="currentColor"
      {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}
    >
      <path d={LETRAS} />
      <path d={ACENTO} fill={acento} />
    </svg>
  );
}
