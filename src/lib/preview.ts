/**
 * On-screen preview renderer. Same unified pipeline as the Word export, but
 * keeps KaTeX's visual HTML (browsers render it beautifully) and applies the
 * bidi fixes as attributes:
 *  - inline `.katex` gets an LTR isolate so equations don't scramble RTL prose,
 *  - block elements get `dir="auto"` so a mixed Hebrew/English doc aligns
 *    each paragraph by its own content — exactly what Word will do on paste.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeStringify from "rehype-stringify";
import { visit, SKIP } from "unist-util-visit";
import type { Element, Root } from "hast";
import { detectDirection, type Direction } from "./bidi";
import { normalizeDisplayMath } from "./mathSteps";

const AUTO_DIR_BLOCKS = new Set(["p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "td", "th"]);

function classList(node: Element): string[] {
  const cls = node.properties?.className;
  return Array.isArray(cls) ? cls.map(String) : typeof cls === "string" ? [cls] : [];
}

function rehypeBidiPreview() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index, parent) => {
      const classes = classList(node);

      // Display math is already a block of its own — leave KaTeX to center it.
      if (classes.includes("katex-display")) return SKIP;

      if (classes.includes("katex") && parent && typeof index === "number") {
        const isolate: Element = {
          type: "element",
          tagName: "span",
          properties: { dir: "ltr" },
          children: [node],
        };
        parent.children[index] = isolate;
        return SKIP;
      }

      if (AUTO_DIR_BLOCKS.has(node.tagName)) {
        node.properties = { ...node.properties, dir: "auto" };
      }
    });
  };
}

export interface PreviewResult {
  html: string;
  direction: Direction;
}

export async function renderPreviewHtml(markdown: string): Promise<PreviewResult> {
  const direction = detectDirection(markdown);
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeKatex, { strict: false })
    .use(rehypeBidiPreview)
    .use(rehypeStringify)
    .process(normalizeDisplayMath(markdown));
  return { html: String(file), direction };
}
