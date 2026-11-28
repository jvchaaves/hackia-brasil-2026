// Mini-renderizador de TeX para HTML (reserva sem dependência). Cobre o que aparece em aula de
// reforço: frações, raiz, potência, índice, letras gregas e operadores. Tudo é escapado.
// Se o time aprovar o KaTeX (D12), basta trocar `texParaHtml` por `katex.renderToString`.

const SIMBOLOS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ",
  pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω",
  Delta: "Δ", Gamma: "Γ", Theta: "Θ", Lambda: "Λ", Sigma: "Σ", Phi: "Φ", Omega: "Ω", Pi: "Π",
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", to: "→", rightarrow: "→", leftarrow: "←",
  Rightarrow: "⇒", leftrightarrow: "↔", rightleftharpoons: "⇌", leq: "≤", le: "≤", geq: "≥", ge: "≥",
  neq: "≠", ne: "≠", approx: "≈", infty: "∞", degree: "°", circ: "°", in: "∈", cup: "∪", cap: "∩",
  sum: "∑", int: "∫", partial: "∂", quad: " ", ",": " ", ";": " ", " ": " ",
  sin: "sen", cos: "cos", tan: "tg", log: "log", ln: "ln", left: "", right: "",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function texParaHtml(fonte: string): string {
  let i = 0;
  const s = fonte;

  function grupo(): string {
    // lê {…} ou um único átomo
    while (s[i] === " ") i++;
    if (s[i] === "{") {
      i++;
      const h = sequencia("}");
      i++; // fecha }
      return h;
    }
    return atomo();
  }

  function atomo(): string {
    const c = s[i];
    if (c === undefined) return "";
    if (c === "\\") {
      i++;
      let nome = "";
      if (/[a-zA-Z]/.test(s[i] ?? "")) while (/[a-zA-Z]/.test(s[i] ?? "")) nome += s[i++];
      else nome = s[i++] ?? "";
      if (nome === "frac" || nome === "dfrac") {
        const num = grupo();
        const den = grupo();
        return `<span class="tex-frac"><span class="tex-num">${num}</span><span class="tex-den">${den}</span></span>`;
      }
      if (nome === "sqrt") return `<span class="tex-raiz">√<span class="tex-radicando">${grupo()}</span></span>`;
      if (nome === "text" || nome === "mathrm") return `<span class="tex-texto">${grupo()}</span>`;
      if (nome === "vec") return `<span class="tex-vec">${grupo()}</span>`;
      if (nome in SIMBOLOS) return esc(SIMBOLOS[nome]);
      return esc(nome);
    }
    i++;
    if (c === "{") { const h = sequencia("}"); i++; return h; }
    if (c === "-") return "−";
    if (/[a-zA-Z]/.test(c)) return `<i>${esc(c)}</i>`;
    return esc(c);
  }

  function sequencia(fim?: string): string {
    let out = "";
    while (i < s.length && s[i] !== fim) {
      if (s[i] === "^") { i++; out += `<sup>${grupo()}</sup>`; }
      else if (s[i] === "_") { i++; out += `<sub>${grupo()}</sub>`; }
      else if (s[i] === "}") { i++; } // chave sobrando: ignora
      else out += atomo();
    }
    return out;
  }

  return sequencia();
}
