import { describe, it, expect } from "vitest";
import { buildDocsHtml } from "./docsExport";

const hebrewDoc = `# כותרת

המשוואה $x^2 + 4x = 12$ בתוך משפט.

$$V(t) = V_{rest} + R I_{in}$$

English paragraph with $\\alpha \\le \\beta$ inline.
`;

describe("buildDocsHtml", () => {
  it("contains no MathML and no raw LaTeX (Docs supports neither)", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl");
    expect(html).not.toContain("<math");
    expect(html).not.toContain("\\frac");
    expect(html).not.toContain("$");
  });

  it("renders inline math as Unicode text in an LTR isolate", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl");
    expect(html).toContain("x² + 4x = 12");
    expect(html).toMatch(/<span dir="ltr">x² \+ 4x = 12<\/span>/);
  });

  it("renders display math as its own centered LTR paragraph", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/<p[^>]*dir="ltr"[^>]*>V\(t\) = Vᵣₑₛₜ \+ R Iᵢₙ<\/p>/);
  });

  it("keeps per-block direction for mixed documents", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/<p dir="rtl">המשוואה/);
    expect(html).toMatch(/<p dir="ltr">English paragraph/);
  });

  it("wraps the payload in the document direction", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl");
    expect(html).toMatch(/^<div dir="rtl"/);
  });

  it("applies font styling options like the Word path", async () => {
    const html = await buildDocsHtml(hebrewDoc, "rtl", { fontFamily: "David", fontSizePt: 12 });
    expect(html).toContain("David");
    expect(html).toMatch(/font-size:12pt/);
  });
});
