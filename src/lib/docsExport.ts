/**
 * Google-Docs-target export. Docs' HTML paste importer supports neither
 * MathML (no native equation conversion like Word) nor LaTeX — so equations
 * are converted to Unicode math TEXT (x², τₘ, ∑) which pastes losslessly
 * and stays editable. Everything else reuses the shared Word transform:
 * per-block direction, font styling, structural inline styles.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import type { Root } from "hast";
import type { Direction } from "./bidi";
import { applyWordTransforms, type WordStyleOptions } from "./wordExport";
import { normalizeDisplayMath } from "./mathSteps";
import { latexToUnicode } from "./unicodeMath";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function buildDocsHtml(
  markdown: string,
  direction: Direction,
  style: WordStyleOptions = {},
): Promise<string> {
  const source = normalizeDisplayMath(markdown);

  // Swap math for placeholder tokens BEFORE markdown parsing; the tokens are
  // plain Latin text so they can't disturb per-block direction voting more
  // than an actual equation would.
  const blocks: string[] = [];
  const inlines: string[] = [];
  let text = source.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner: string) => {
    blocks.push(latexToUnicode(inner.trim()));
    return `\n\nMBLK${blocks.length - 1}TOK\n\n`;
  });
  text = text.replace(/\$([^$\n]+)\$/g, (_, inner: string) => {
    inlines.push(latexToUnicode(inner.trim()));
    return `MINL${inlines.length - 1}TOK`;
  });

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(() => (tree: Root) => applyWordTransforms(tree, direction, style))
    .use(rehypeStringify)
    .process(text);
  let html = String(file);

  // Replace tokens in the serialized HTML. Display blocks own their
  // paragraph (token was isolated by blank lines), which the per-block pass
  // already tagged dir="ltr" — the equation text needs no extra wrapper.
  html = html.replace(/MBLK(\d+)TOK/g, (_, i: string) => escapeHtml(blocks[Number(i)] ?? ""));
  html = html.replace(/MINL(\d+)TOK/g, (_, i: string) => `<span dir="ltr">${escapeHtml(inlines[Number(i)] ?? "")}</span>`);

  return html;
}
