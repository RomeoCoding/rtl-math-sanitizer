import { describe, it, expect } from "vitest";
import { sanitizeRenderedHtml, containsRenderedMath } from "./htmlImport";

// Trimmed-down but structurally faithful ChatGPT/Claude KaTeX output.
const katexSelection = `<p>שלום <span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></mrow><annotation encoding="application/x-tex">E=mc^2</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base"><span class="mord mathnormal">E</span></span></span></span> עולם</p><button aria-label="Copy">Copy</button>`;

// MathJax v3 CHTML with assistive MathML (Gemini-style).
const mathjaxSelection = `<p>Given <mjx-container class="MathJax" jax="CHTML"><mjx-math class="MJX-TEX"><mjx-mi class="mjx-i"><mjx-c class="mjx-c1D465"></mjx-c></mjx-mi></mjx-math><mjx-assistive-mml unselectable="on" display="inline"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math></mjx-assistive-mml></mjx-container> we solve.</p>`;

const mathjaxDisplay = `<mjx-container class="MathJax" jax="CHTML" display="true"><mjx-math></mjx-math><mjx-assistive-mml display="block"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>y</mi></math></mjx-assistive-mml></mjx-container>`;

describe("containsRenderedMath", () => {
  it("detects KaTeX markup", () => {
    expect(containsRenderedMath(katexSelection)).toBe(true);
  });
  it("detects MathJax markup", () => {
    expect(containsRenderedMath(mathjaxSelection)).toBe(true);
  });
  it("rejects plain prose", () => {
    expect(containsRenderedMath("<p>just text</p>")).toBe(false);
  });
});

describe("sanitizeRenderedHtml — KaTeX path", () => {
  it("keeps only the MathML, drops KaTeX visual HTML", () => {
    const { html } = sanitizeRenderedHtml(katexSelection);
    expect(html).toContain("<math");
    expect(html).not.toContain("katex-html");
    expect(html).not.toContain("mathnormal");
  });

  it("wraps inline math in an LTR isolate", () => {
    const { html } = sanitizeRenderedHtml(katexSelection);
    expect(html).toMatch(/<span dir="ltr"[^>]*><math/);
  });

  it("protects spaces around inline math with NBSP", () => {
    const { html } = sanitizeRenderedHtml(katexSelection);
    // "שלום " before and " עולם" after the equation must survive Word's
    // whitespace normalization at math-zone boundaries.
    expect(html).toMatch(/ <span dir="ltr"/);
    expect(html).toMatch(/<\/span> /);
  });

  it("strips UI chrome (buttons)", () => {
    const { html } = sanitizeRenderedHtml(katexSelection);
    expect(html).not.toContain("<button");
  });

  it("detects Hebrew prose as RTL and wraps accordingly", () => {
    const { html, direction } = sanitizeRenderedHtml(katexSelection);
    expect(direction).toBe("rtl");
    expect(html).toMatch(/^<div dir="rtl"/);
  });

  it("returns math-free plain text for the text/plain fallback", () => {
    const { plainText } = sanitizeRenderedHtml(katexSelection);
    expect(plainText).toContain("שלום");
    // KaTeX renders the equation twice (MathML + HTML); plain text must not
    // duplicate it, and ideally omits math internals entirely.
    expect(plainText).not.toContain("EE");
  });
});

describe("sanitizeRenderedHtml — MathJax path", () => {
  it("recovers assistive MathML and drops mjx chrome", () => {
    const { html } = sanitizeRenderedHtml(mathjaxSelection);
    expect(html).toContain("<math");
    expect(html).toContain("<mi>x</mi>");
    expect(html).not.toContain("mjx-container");
    expect(html).not.toContain("mjx-c1D465");
  });

  it("detects English prose as LTR", () => {
    const { direction } = sanitizeRenderedHtml(mathjaxSelection);
    expect(direction).toBe("ltr");
  });

  it("marks display containers as block math", () => {
    const { html } = sanitizeRenderedHtml(mathjaxDisplay);
    expect(html).toMatch(/<math[^>]*display="block"/);
  });

  it("converts comma operators to mtext on the rendered-HTML path too", () => {
    const withComma = `<p>מעל <span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mo stretchy="false">{</mo><mi>a</mi><mo separator="true">,</mo><mi>b</mi><mo stretchy="false">}</mo></mrow></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base">x</span></span></span> נמשיך.</p>`;
    const { html } = sanitizeRenderedHtml(withComma);
    expect(html).not.toMatch(/<mo[^>]*>,<\/mo>/);
    expect(html).toContain("<mtext>,</mtext>");
  });

  it("declares dir=ltr on math from both KaTeX and MathJax paths", () => {
    for (const src of [katexSelection, mathjaxSelection, mathjaxDisplay]) {
      const { html } = sanitizeRenderedHtml(src);
      const mathTags = html.match(/<math[^>]*>/g) ?? [];
      expect(mathTags.length).toBeGreaterThan(0);
      for (const tag of mathTags) {
        expect(tag).toContain('dir="ltr"');
      }
    }
  });
});
