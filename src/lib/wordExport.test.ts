import { describe, it, expect } from "vitest";
import { buildWordHtml } from "./wordExport";

const hebrewDoc = `# כותרת

זהו משפט עם נוסחה $E = mc^2$ בתוכו.

$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$

- פריט ראשון
- פריט שני
`;

const englishDoc = `Inline $a^2 + b^2 = c^2$ math.`;

describe("buildWordHtml", () => {
  it("emits MathML <math> elements for Word", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).toContain("<math");
    expect(html).toContain("http://www.w3.org/1998/Math/MathML");
  });

  it("strips KaTeX visual HTML (Word cannot use it)", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).not.toContain("katex-html");
    expect(html).not.toContain('class="katex"');
  });

  it("strips the LaTeX source annotation", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).not.toContain("<annotation");
  });

  it("wraps inline math in an LTR isolate span", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/<span dir="ltr"[^>]*><math/);
  });

  it("marks display math as block", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/<math[^>]*display="block"/);
  });

  it("strips invisible operators (U+2061..U+2064) that Word renders as tofu boxes", async () => {
    // \exp(...) makes KaTeX emit <mo>&FunctionApplication;</mo> (U+2061);
    // Word draws it as □ inside the equation. Same for invisible times
    // (implicit multiplication) and friends.
    const md = "$$V(t) = 1 - \\exp\\left(-\\frac{t}{\\tau_m}\\right)$$";
    const html = await buildWordHtml(md, "ltr");
    expect(html).not.toMatch(/[⁡-⁤]/);
    // The function name itself must survive.
    expect(html).toContain("exp");
  });

  it("converts comma/semicolon operators to mtext so Word cannot absorb them as delimiter separators", async () => {
    // The failing case: $\{a,b\}$ — an mrow that is exactly fence…fence
    // becomes a Word delimiter object (m:d) whose "," turns into a
    // locale-formatted separator (geresh-like in RTL paragraphs). A comma
    // that is <mtext> instead of <mo> can never be claimed as a separator.
    const html = await buildWordHtml("מעל $\\{a,b\\}$ וגם $x;y$ וכן $a,b$", "rtl");
    expect(html).not.toMatch(/<mo[^>]*>,<\/mo>/);
    expect(html).not.toMatch(/<mo[^>]*>;<\/mo>/);
    expect((html.match(/<mtext>,<\/mtext>/g) ?? []).length).toBe(2);
    expect((html.match(/<mtext>;<\/mtext>/g) ?? []).length).toBe(1);
  });

  it("declares dir=ltr on every math element (RTL math zones mirror commas to geresh)", async () => {
    const html = await buildWordHtml("קבוצה $\\{a, b\\}$ וגם $$\\{c, d\\}$$", "rtl");
    const mathTags = html.match(/<math[^>]*>/g) ?? [];
    expect(mathTags.length).toBe(2);
    for (const tag of mathTags) {
      expect(tag).toContain('dir="ltr"');
    }
  });

  it("wraps the payload in dir=rtl when direction is rtl", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/^<div dir="rtl"/);
  });

  it("wraps in dir=ltr for LTR docs", async () => {
    const html = await buildWordHtml(englishDoc, "ltr");
    expect(html).toMatch(/^<div dir="ltr"/);
  });

  it("protects spaces around inline math with NBSP (Word drops plain spaces at math boundaries)", async () => {
    const html = await buildWordHtml("המילה שייכת ל $L_1$ וגם ל $L_2$ תמיד", "rtl");
    // Space BEFORE each equation → NBSP ending the preceding text node.
    expect(html).toMatch(/ <span dir="ltr"/);
    // Space AFTER each equation → NBSP starting the following text node.
    expect((html.match(/<\/span> /g) ?? []).length).toBeGreaterThanOrEqual(2);
    // No plain space survives at a math boundary.
    expect(html).not.toMatch(/<\/span> /);
  });

  it("normalizes ASCII hyphen to Hebrew maqaf before inline math (ל-$L_2$ → ל־)", async () => {
    const html = await buildWordHtml("היא שייכת ל-$L_2$ כמובן", "rtl");
    // U+05BE maqaf replaces U+002D between a Hebrew letter and the equation.
    expect(html).toContain("ל־<span dir=\"ltr\"");
    expect(html).not.toContain("ל-<span");
  });

  it("leaves hyphens after Latin letters untouched (pre-$x$ stays a hyphen)", async () => {
    const html = await buildWordHtml("the pre-$x$ factor", "ltr");
    expect(html).toContain("pre-<span dir=\"ltr\"");
    expect(html).not.toContain("־");
  });

  it("does not invent spaces where the author glued a prefix to math", async () => {
    // Hebrew prefix ב- deliberately glued to the equation: stays glued
    // (hyphen becomes maqaf per the normalization, but no space appears).
    const html = await buildWordHtml("שייכת ב-$L_1$ וכו", "rtl");
    expect(html).toMatch(/־<span dir="ltr"/);
    expect(html).not.toMatch(/- <span/);
  });

  it("renders markdown structure (headings, lists)", async () => {
    const html = await buildWordHtml(hebrewDoc, "rtl");
    expect(html).toContain("<h1");
    expect(html).toContain("<li");
  });

  describe("per-block direction (mixed-language documents)", () => {
    const mixedDoc = [
      "## English Section Heading",
      "",
      "An English paragraph with $x^2$ inline math.",
      "",
      "## כותרת בעברית",
      "",
      "פסקה בעברית עם $y^2$ נוסחה בפנים.",
      "",
      "- English item",
      "- פריט בעברית",
    ].join("\n");

    it("gives each block its own dir so English stays LTR inside an RTL doc", async () => {
      const html = await buildWordHtml(mixedDoc, "rtl");
      expect(html).toMatch(/<h2 dir="ltr">English Section Heading/);
      expect(html).toMatch(/<p dir="ltr">An English paragraph/);
      expect(html).toMatch(/<h2 dir="rtl">כותרת בעברית/);
      expect(html).toMatch(/<p dir="rtl">פסקה בעברית/);
      expect(html).toMatch(/<li dir="ltr">English item/);
      expect(html).toMatch(/<li dir="rtl">פריט בעברית/);
    });

    it("ignores math content when deciding a block's direction", async () => {
      // Latin letters inside the equation must not flip a Hebrew paragraph.
      const html = await buildWordHtml("נוסחה $E = mc^2 + abc + xyz$ קצרה", "rtl");
      expect(html).toMatch(/<p dir="rtl">/);
    });

    it("leaves blocks with no strong characters to inherit the document direction", async () => {
      const html = await buildWordHtml("שלום\n\n42 + 17", "rtl");
      expect(html).toMatch(/<p dir="rtl">שלום<\/p>/);
      expect(html).toMatch(/<p>42 \+ 17<\/p>/);
    });
  });

  describe("output styling", () => {
    it("applies font family and base size to text blocks", async () => {
      const html = await buildWordHtml(hebrewDoc, "rtl", { fontFamily: "David", fontSizePt: 12 });
      // Note: the serializer escapes ' as &#x27; — Word parses it fine.
      expect(html).toMatch(/<p style="[^"]*font-family:[^"]*David[^"]*font-size:12pt/);
      expect(html).toMatch(/<li style="[^"]*David/);
    });

    it("scales headings relative to the base size", async () => {
      const html = await buildWordHtml(hebrewDoc, "rtl", { fontFamily: "David", fontSizePt: 12 });
      const h1 = html.match(/<h1 style="([^"]*)"/)?.[1] ?? "";
      expect(h1).toContain("David");
      const h1Size = Number(h1.match(/font-size:(\d+)pt/)?.[1]);
      expect(h1Size).toBeGreaterThan(12);
    });

    it("emits no font styling when options are omitted", async () => {
      const html = await buildWordHtml(hebrewDoc, "rtl");
      expect(html).not.toContain("David");
      expect(html).not.toMatch(/<p style=/);
    });
  });
});
