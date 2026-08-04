import { describe, it, expect } from "vitest";
import { latexToUnicode } from "./unicodeMath";

describe("latexToUnicode", () => {
  it("converts digit and sign superscripts", () => {
    expect(latexToUnicode("x^2 + y^{10}")).toBe("x² + y¹⁰");
    expect(latexToUnicode("e^{-2}")).toBe("e⁻²");
    expect(latexToUnicode("λ^n")).toBe("λⁿ");
  });

  it("converts digit and letter subscripts", () => {
    expect(latexToUnicode("x_1 + L_{2}")).toBe("x₁ + L₂");
    expect(latexToUnicode("\\tau_m")).toBe("τₘ");
    expect(latexToUnicode("V_{rest}")).toBe("Vᵣₑₛₜ");
  });

  it("keeps unconvertible sub/superscripts in readable fallback form", () => {
    // 'q' has no Unicode subscript — fall back to _q rather than garbage.
    expect(latexToUnicode("x_{q}")).toBe("x_q");
    expect(latexToUnicode("x^{ab2}")).toBe("x^(ab2)");
  });

  it("converts Greek letters and common operators", () => {
    expect(latexToUnicode("\\alpha + \\beta = \\gamma")).toBe("α + β = γ");
    expect(latexToUnicode("\\Sigma \\tau \\omega")).toBe("Σ τ ω");
    expect(latexToUnicode("a \\le b \\ge c \\ne d")).toBe("a ≤ b ≥ c ≠ d");
    expect(latexToUnicode("x \\in A \\cap B \\cup C")).toBe("x ∈ A ∩ B ∪ C");
    expect(latexToUnicode("\\pm \\times \\cdot \\infty \\to")).toBe("± × · ∞ →");
    expect(latexToUnicode("L \\subseteq M, \\emptyset")).toBe("L ⊆ M, ∅");
  });

  it("converts \\frac to a slash form", () => {
    expect(latexToUnicode("\\frac{t}{\\tau_m}")).toBe("t/τₘ");
    expect(latexToUnicode("\\frac{a+b}{c}")).toBe("(a+b)/c");
  });

  it("converts \\sqrt", () => {
    expect(latexToUnicode("\\sqrt{N}")).toBe("√N");
    expect(latexToUnicode("\\sqrt{a+b}")).toBe("√(a+b)");
  });

  it("unwraps formatting commands", () => {
    expect(latexToUnicode("\\mathbf{x} \\text{ or } \\mathrm{d}x")).toBe("x or dx");
    expect(latexToUnicode("\\left( x \\right)")).toBe("( x )");
  });

  it("drops spacing commands", () => {
    expect(latexToUnicode("a\\,b\\;c\\quad d")).toBe("a b c d");
  });

  it("handles a realistic full expression", () => {
    // The exponent contains chars with no superscript form (τ, /) — the
    // whole exponent falls back to ^(...) rather than mixing scripts.
    expect(latexToUnicode("V(t) = V_{rest} + RI_{in}\\left(1 - e^{-t/\\tau_m}\\right)")).toBe(
      "V(t) = Vᵣₑₛₜ + RIᵢₙ(1 - e^(-t/τₘ))",
    );
  });
});
