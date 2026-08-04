/**
 * LaTeX → Unicode plain-text math. Used for paste targets that support
 * neither MathML nor LaTeX (Google Docs, Gmail, plain editors): `x^2 + 4x`
 * becomes `x² + 4x`, `\tau_m` becomes `τₘ`. Pragmatic 90% converter — the
 * goal is readable text, not typeset perfection. Unconvertible fragments
 * degrade to readable ASCII fallbacks (`^(...)`, `_q`), never to garbage.
 */

const COMMANDS: Record<string, string> = {
  // Greek (lowercase + common uppercase)
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ", lambda: "λ",
  mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ",
  upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
  Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  // Operators & relations
  pm: "±", mp: "∓", times: "×", cdot: "·", div: "÷",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈",
  equiv: "≡", propto: "∝", sim: "~",
  in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇",
  cap: "∩", cup: "∪", emptyset: "∅", varnothing: "∅", setminus: "∖",
  forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨",
  to: "→", rightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Leftarrow: "⇐",
  leftrightarrow: "↔", Leftrightarrow: "⇔", mapsto: "↦",
  infty: "∞", partial: "∂", nabla: "∇", sum: "∑", prod: "∏", int: "∫",
  oint: "∮", angle: "∠", perp: "⊥", parallel: "∥",
  ell: "ℓ", hbar: "ℏ", Re: "ℜ", Im: "ℑ", aleph: "ℵ",
  ldots: "…", cdots: "⋯", dots: "…", vdots: "⋮", prime: "′",
  circ: "∘", bullet: "•", star: "⋆", oplus: "⊕", otimes: "⊗",
  // Named functions stay as words
  exp: "exp", log: "log", ln: "ln", sin: "sin", cos: "cos", tan: "tan",
  min: "min", max: "max", det: "det", dim: "dim", lim: "lim", bmod: "mod",
};

const SUPERSCRIPTS: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶",
  "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼",
  "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ",
};

const SUBSCRIPTS: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆",
  "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", "=": "₌",
  "(": "₍", ")": "₎",
  a: "ₐ", e: "ₑ", h: "ₕ", i: "ᵢ", j: "ⱼ", k: "ₖ", l: "ₗ", m: "ₘ",
  n: "ₙ", o: "ₒ", p: "ₚ", r: "ᵣ", s: "ₛ", t: "ₜ", u: "ᵤ", v: "ᵥ", x: "ₓ",
};

// Placeholder tokens for literal \{ \} so the final grouping-brace sweep
// doesn't eat them. Private-use codepoints never appear in real input.
const LBRACE = "";
const RBRACE = "";

/** Wrap in parens when the fragment would be ambiguous next to / or √. */
function parenthesize(s: string): string {
  return /[+\-\s]/.test(s.trim()) ? `(${s.trim()})` : s.trim();
}

function mapScript(content: string, table: Record<string, string>, marker: "^" | "_"): string {
  const chars = [...content];
  // Digits/signs always map; letter runs map only when every char has a
  // form (subscripts) or the group is a single mappable char — mixed
  // alphanumerics read badly half-mapped.
  const allDigitSign = chars.every((c) => /[0-9+\-−=()]/.test(c));
  const singleMappable = chars.length === 1 && table[content] !== undefined;
  const allMappableLetters =
    marker === "_" && /^[a-z]+$/.test(content) && chars.every((c) => table[c] !== undefined);
  if (allDigitSign || singleMappable || allMappableLetters) {
    return chars.map((c) => table[c]).join("");
  }
  // Readable fallback: single char keeps a bare marker, groups get parens.
  return chars.length === 1 ? `${marker}${content}` : `${marker}(${content})`;
}

export function latexToUnicode(latex: string): string {
  let s = latex;

  // Structural fences
  s = s.replace(/\\left\s*/g, "").replace(/\\right\s*/g, "");
  s = s.replace(/\\\{/g, LBRACE).replace(/\\\}/g, RBRACE);
  s = s.replace(/\\\\/g, "\n"); // aligned-row breaks
  s = s.replace(/&/g, ""); // alignment anchors

  // Wrapper commands — unwrap content (innermost-first via loop)
  const UNWRAP =
    /\\(?:text|textbf|textit|mathrm|mathbf|mathit|mathsf|mathcal|mathbb|boldsymbol|operatorname|hat|bar|vec|overline|underline|tilde)\{([^{}]*)\}/;
  while (UNWRAP.test(s)) s = s.replace(UNWRAP, "$1");

  // \frac and \sqrt — innermost-first
  const FRAC = /\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/;
  while (FRAC.test(s)) {
    s = s.replace(FRAC, (_, a: string, b: string) => `${parenthesize(a)}/${parenthesize(b)}`);
  }
  const SQRT = /\\sqrt\{([^{}]*)\}/;
  while (SQRT.test(s)) s = s.replace(SQRT, (_, a: string) => `√${parenthesize(a)}`);

  // Symbol commands
  s = s.replace(/\\([a-zA-Z]+)/g, (whole, name: string) => COMMANDS[name] ?? whole);

  // Spacing commands
  s = s.replace(/\\[,;:!]|\\quad|\\qquad/g, " ");

  // Scripts — innermost-first so nested groups resolve before outer ones
  const SUP = /\^\{([^{}]*)\}|\^([^\s{}_^])/;
  while (SUP.test(s)) {
    s = s.replace(SUP, (_, g: string | undefined, c: string | undefined) =>
      mapScript(g ?? c ?? "", SUPERSCRIPTS, "^"),
    );
  }
  const SUB = /_\{([^{}]*)\}|_([^\s{}_^])/;
  while (SUB.test(s)) {
    s = s.replace(SUB, (_, g: string | undefined, c: string | undefined) =>
      mapScript(g ?? c ?? "", SUBSCRIPTS, "_"),
    );
  }

  // Drop grouping braces, restore literal ones, tidy whitespace
  s = s.replace(/[{}]/g, "");
  s = s.replaceAll(LBRACE, "{").replaceAll(RBRACE, "}");
  s = s.replace(/[ \t]{2,}/g, " ").trim();
  return s;
}
