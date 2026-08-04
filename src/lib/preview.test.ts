import { describe, it, expect } from "vitest";
import { renderPreviewHtml } from "./preview";

const hebrewDoc = `# כותרת

משפט עם $E = mc^2$ בפנים.

English paragraph here.

$$x = 1$$
`;

describe("renderPreviewHtml", () => {
  it("keeps KaTeX visual output for the on-screen preview", async () => {
    const { html } = await renderPreviewHtml(hebrewDoc);
    expect(html).toContain("katex");
  });

  it("wraps inline equations in LTR isolates", async () => {
    const { html } = await renderPreviewHtml(hebrewDoc);
    expect(html).toMatch(/<span dir="ltr"[^>]*><span[^>]*class="katex"/);
  });

  it("gives block elements dir=auto so mixed paragraphs self-align", async () => {
    const { html } = await renderPreviewHtml(hebrewDoc);
    expect(html).toMatch(/<p dir="auto">/);
    expect(html).toMatch(/<h1 dir="auto">/);
  });

  it("reports the detected document direction", async () => {
    const { direction } = await renderPreviewHtml(hebrewDoc);
    expect(direction).toBe("rtl");
    expect((await renderPreviewHtml("plain english")).direction).toBe("ltr");
  });
});
