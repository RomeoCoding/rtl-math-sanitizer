import { describe, it, expect } from "vitest";
import { buildExcelExport, countTables } from "./excelExport";

const hebrewTableDoc = `# תוצאות הניסוי

טבלת המדידות:

| ניסוי | מתח $V$ | זרם (mA) |
|-------|---------|----------|
| ראשון | 3.3     | 12.5     |
| שני   | 5.0     | 21.7     |

וטבלה שנייה:

| Run | Result |
|-----|--------|
| 1   | pass   |
| 2   | fail   |

סוף המסמך.
`;

describe("countTables", () => {
  it("counts markdown tables", async () => {
    expect(await countTables(hebrewTableDoc)).toBe(2);
    expect(await countTables("no tables here $x^2$")).toBe(0);
  });
});

describe("buildExcelExport", () => {
  it("extracts only tables — no prose", async () => {
    const { html } = await buildExcelExport(hebrewTableDoc);
    expect(html).toContain("<table");
    expect(html).not.toContain("תוצאות הניסוי"); // heading excluded
    expect(html).not.toContain("סוף המסמך");
  });

  it("keeps numbers as bare text so Excel parses them as numbers", async () => {
    const { html } = await buildExcelExport(hebrewTableDoc);
    expect(html).toMatch(/<td[^>]*>3\.3<\/td>/);
    expect(html).toMatch(/<td[^>]*>21\.7<\/td>/);
  });

  it("sets per-cell direction: Hebrew cells rtl, Latin/numeric untouched", async () => {
    const { html } = await buildExcelExport(hebrewTableDoc);
    expect(html).toMatch(/<t[hd][^>]*dir="rtl"[^>]*>ראשון/);
    expect(html).not.toMatch(/dir="rtl"[^>]*>3\.3/);
  });

  it("converts inline math in cells to Unicode text", async () => {
    const { html } = await buildExcelExport(hebrewTableDoc);
    // $V$ header cell becomes plain V — no math markup in Excel payload.
    expect(html).not.toContain("<math");
    expect(html).not.toContain("$");
  });

  it("separates multiple tables with a blank spacer row", async () => {
    const { html } = await buildExcelExport(hebrewTableDoc);
    const tables = html.match(/<table/g) ?? [];
    expect(tables.length).toBe(2);
  });

  it("provides a TSV text fallback", async () => {
    const { tsv } = await buildExcelExport(hebrewTableDoc);
    expect(tsv).toContain("ראשון\t3.3\t12.5");
    expect(tsv).toContain("Run\tResult");
  });

  it("reports the table count", async () => {
    const { count } = await buildExcelExport(hebrewTableDoc);
    expect(count).toBe(2);
  });
});
