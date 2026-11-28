// Parser de expressões de uma variável (x), sem eval. Aceita "y = x^2 - 4", "2x", "sin(x)", "sqrt(x)".

type Token =
  | { t: "num"; v: number }
  | { t: "id"; v: string }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" | "(" | ")" };

const FUNCOES: Record<string, (a: number) => number> = {
  sin: Math.sin, sen: Math.sin, cos: Math.cos, tan: Math.tan, tg: Math.tan,
  sqrt: Math.sqrt, raiz: Math.sqrt, abs: Math.abs, exp: Math.exp,
  ln: Math.log, log: Math.log10,
};
const CONSTANTES: Record<string, number> = { pi: Math.PI, e: Math.E };

function tokenizar(src: string): Token[] {
  const s = src.replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/[·×]/g, "*").replace(/−/g, "-").replace(/,/g, ".");
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const v = Number(s.slice(i, j));
      if (Number.isNaN(v)) throw new Error(`número inválido em ${i}`);
      out.push({ t: "num", v });
      i = j;
    } else if (/[a-zA-Z]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
      const palavra = s.slice(i, j).toLowerCase();
      // "2xsin" ou "xx": quebra identificadores colados em x / funções conhecidas
      out.push(...quebrarIdentificador(palavra));
      i = j;
    } else if ("+-*/^()".includes(c)) {
      out.push({ t: "op", v: c as "+" });
      i++;
    } else {
      throw new Error(`caractere inesperado: ${c}`);
    }
  }
  return out;
}

function quebrarIdentificador(p: string): Token[] {
  const conhecidos = [...Object.keys(FUNCOES), ...Object.keys(CONSTANTES), "x"].sort((a, b) => b.length - a.length);
  const out: Token[] = [];
  let resto = p;
  while (resto) {
    const k = conhecidos.find((n) => resto.startsWith(n));
    if (!k) throw new Error(`nome desconhecido: ${resto}`);
    out.push({ t: "id", v: k });
    resto = resto.slice(k.length);
  }
  return out;
}

type No = (x: number) => number;

/** Compila a expressão numa função f(x). Lança erro se a sintaxe for inválida. */
export function compilarExpressao(fonte: string): No {
  const semY = fonte.includes("=") ? fonte.slice(fonte.lastIndexOf("=") + 1) : fonte;
  const tk = tokenizar(semY);
  let i = 0;
  const olhar = () => tk[i];
  const ehOp = (v: string) => olhar()?.t === "op" && olhar()!.v === v;

  function expr(): No {
    let a = termo();
    while (ehOp("+") || ehOp("-")) {
      const op = (tk[i++] as { v: string }).v;
      const l = a, r = termo();
      a = op === "+" ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
    }
    return a;
  }
  function comecaFator(): boolean {
    const k = olhar();
    return !!k && (k.t === "num" || k.t === "id" || (k.t === "op" && k.v === "("));
  }
  function termo(): No {
    let a = unario();
    for (;;) {
      if (ehOp("*") || ehOp("/")) {
        const op = (tk[i++] as { v: string }).v;
        const l = a, r = unario();
        a = op === "*" ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
      } else if (comecaFator()) {
        const l = a, r = potencia(); // multiplicação implícita: 2x, 3(x+1)
        a = (x) => l(x) * r(x);
      } else return a;
    }
  }
  function unario(): No {
    if (ehOp("-")) { i++; const a = unario(); return (x) => -a(x); }
    if (ehOp("+")) { i++; return unario(); }
    return potencia();
  }
  function potencia(): No {
    const base = atomo();
    if (ehOp("^")) { i++; const exp = unario(); return (x) => Math.pow(base(x), exp(x)); }
    return base;
  }
  function atomo(): No {
    const k = tk[i++];
    if (!k) throw new Error("expressão incompleta");
    if (k.t === "num") return () => k.v;
    if (k.t === "id") {
      if (k.v === "x") return (x) => x;
      if (k.v in CONSTANTES) return () => CONSTANTES[k.v];
      const f = FUNCOES[k.v];
      if (!ehOp("(")) { const a = potencia(); return (x) => f(a(x)); } // "sin x"
      i++;
      const a = expr();
      if (!ehOp(")")) throw new Error("faltou )");
      i++;
      return (x) => f(a(x));
    }
    if (k.v === "(") {
      const a = expr();
      if (!ehOp(")")) throw new Error("faltou )");
      i++;
      return a;
    }
    throw new Error(`símbolo inesperado: ${k.v}`);
  }

  const f = expr();
  if (i < tk.length) throw new Error("sobrou texto na expressão");
  return f;
}
