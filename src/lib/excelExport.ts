/**
 * Excel-target export: extracts ONLY the tables from a markdown document
 * and builds a clipboard payload Excel pastes cleanly:
 *  - numeric cells stay bare text so Excel's parser types them as numbers,
 *  - Hebrew/Arabic cells carry dir="rtl" (Excel honours it per cell),
 *  - inline math in cells becomes Unicode text (Excel has no math zones),
 *  - text/plain fallback is TSV — Excel's native plain-text format.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";
import type { Root, Table, TableRow, TableCell, PhrasingContent } from "mdast";
import { strongDirection } from "./bidi";
import { latexToUnicode } from "./unicodeMath";

function cellText(cell: TableCell): string {
  let out = "";
  const walk = (nodes: PhrasingContent[]): void => {
    for (const node of nodes) {
      switch (node.type) {
        case "text":
          out += node.value;
          break;
        case "inlineCode":
          out += node.value;
          break;
        // remark-math inline node — convert to Unicode math text.
        case "inlineMath" as never:
          out += latexToUnicode((node as unknown as { value: string }).value);
          break;
        default:
          if ("children" in node) walk(node.children as PhrasingContent[]);
      }
    }
  };
  walk(cell.children as PhrasingContent[]);
  return out.trim();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function parseTables(markdown: string): Promise<Table[]> {
  const tree = unified().use(remarkParse).use(remarkGfm).use(remarkMath).parse(markdown) as Root;
  const tables: Table[] = [];
  visit(tree, "table", (node: Table) => {
    tables.push(node);
  });
  return tables;
}

export async function countTables(markdown: string): Promise<number> {
  return (await parseTables(markdown)).length;
}

export interface ExcelExport {
  html: string;
  tsv: string;
  count: number;
}

export async function buildExcelExport(markdown: string): Promise<ExcelExport> {
  const tables = await parseTables(markdown);

  const htmlTables: string[] = [];
  const tsvBlocks: string[] = [];

  for (const table of tables) {
    const rowsHtml: string[] = [];
    const rowsTsv: string[] = [];
    table.children.forEach((row: TableRow, rowIndex: number) => {
      const tag = rowIndex === 0 ? "th" : "td";
      const cellsHtml = row.children.map((cell: TableCell) => {
        const text = cellText(cell);
        // Only strong-RTL cells get a dir — numbers and Latin text must stay
        // neutral so Excel's own alignment rules apply.
        const dir = strongDirection(text) === "rtl" ? ' dir="rtl"' : "";
        return `<${tag}${dir}>${escapeHtml(text)}</${tag}>`;
      });
      rowsHtml.push(`<tr>${cellsHtml.join("")}</tr>`);
      rowsTsv.push(row.children.map((cell: TableCell) => cellText(cell)).join("\t"));
    });
    htmlTables.push(`<table border="1">${rowsHtml.join("")}</table>`);
    tsvBlocks.push(rowsTsv.join("\n"));
  }

  return {
    html: htmlTables.join("<br>"),
    tsv: tsvBlocks.join("\n\n"),
    count: tables.length,
  };
}
