/**
 * Sanitizes RENDERED HTML selections (ChatGPT, Claude, Gemini pages) into a
 * Word-ready payload — the content-script capture path.
 *
 * LLM sites have already typeset the math, so there is no LaTeX to re-parse:
 *  - KaTeX (ChatGPT/Claude) embeds MathML in `.katex-mathml` — the shared
 *    Word transform extracts it.
 *  - MathJax v3 (CHTML) hides MathML in `<mjx-assistive-mml>` — recovered
 *    here before the shared transform runs.
 */

import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";
import { visit, SKIP } from "unist-util-visit";
import type { Element, Root } from "hast";
import { detectDirection, type Direction } from "./bidi";
import { applyWordTransforms, type WordStyleOptions } from "./wordExport";

/** Cheap routing check for the content script: is math already typeset? */
export function containsRenderedMath(html: string): boolean {
  return /class="[^"]*katex|<mjx-container|<math[\s>]/.test(html);
}

// Site chrome that must never reach Word.
const STRIP_TAGS = new Set([
  "script",
  "style",
  "button",
  "input",
  "select",
  "textarea",
  "iframe",
  "canvas",
  "video",
  "audio",
  "svg",
  "nav",
]);

function classList(node: Element): string[] {
  const cls = node.properties?.className;
  return Array.isArray(cls) ? cls.map(String) : typeof cls === "string" ? [cls] : [];
}

function findByTag(node: Element, tag: string): Element | null {
  if (node.tagName === tag) return node;
  for (const child of node.children) {
    if (child.type === "element") {
      const found = findByTag(child, tag);
      if (found) return found;
    }
  }
  return null;
}

/** Collect visible text, skipping math internals and KaTeX's duplicate HTML. */
function extractPlainText(tree: Root): string {
  let out = "";
  visit(tree, (node, _index, parent) => {
    if (node.type === "element") {
      const el = node as Element;
      if (el.tagName === "math" || classList(el).includes("katex-html")) return SKIP;
      // Block-ish boundaries become line breaks in the text/plain fallback.
      if (["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "br", "tr"].includes(el.tagName)) {
        out += "\n";
      }
    }
    if (node.type === "text" && parent?.type === "element") {
      out += node.value;
    }
  });
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export interface SanitizedSelection {
  html: string;
  plainText: string;
  direction: Direction;
}

export function sanitizeRenderedHtml(html: string, style: WordStyleOptions = {}): SanitizedSelection {
  const tree = fromHtml(html, { fragment: true }) as Root;

  // Pass A — strip site chrome.
  visit(tree, "element", (node: Element, index, parent) => {
    if (!parent || typeof index !== "number") return;
    if (STRIP_TAGS.has(node.tagName)) {
      parent.children.splice(index, 1);
      return [SKIP, index];
    }
  });

  // Pass B — MathJax: replace <mjx-container> with its assistive MathML.
  visit(tree, "element", (node: Element, index, parent) => {
    if (!parent || typeof index !== "number") return;
    if (node.tagName !== "mjx-container") return;
    const assistive = findByTag(node, "mjx-assistive-mml");
    const math = assistive ? findByTag(assistive, "math") : findByTag(node, "math");
    if (math) {
      // MathJax marks block equations with display="true" (or bare `display`,
      // which the parser may surface as boolean true).
      const isDisplay =
        String(node.properties?.display) === "true" ||
        assistive?.properties?.display === "block";
      if (isDisplay) math.properties = { ...math.properties, display: "block" };
      parent.children[index] = math;
      return SKIP;
    }
    // No recoverable MathML — drop the container rather than paste garbage glyphs.
    parent.children.splice(index, 1);
    return [SKIP, index];
  });

  // Plain text + direction come from prose only (math stripped) — an
  // equation-dense answer must not flip the detected direction.
  const plainText = extractPlainText(tree);
  const direction = detectDirection(plainText);

  // Pass C — shared Word transform: KaTeX→MathML, LTR isolates, inline
  // styles, dir wrapper.
  applyWordTransforms(tree, direction, style);

  return { html: toHtml(tree), plainText, direction };
}
