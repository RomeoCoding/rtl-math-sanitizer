/**
 * Builds the `text/html` clipboard payload for Microsoft Word.
 *
 * Word's HTML paste importer:
 *  - converts raw MathML (`<math>`) into native OMML equations,
 *  - ignores CSS classes entirely (inline styles only),
 *  - respects `dir` attributes for paragraph direction.
 *
 * So this module renders the markdown through the SAME pipeline as the
 * preview (remark-math + rehype-katex), then post-processes the hast tree:
 * KaTeX's visual spans are discarded and only the embedded MathML survives,
 * inline equations get an LTR isolate, and the whole payload is wrapped in
 * `<div dir="rtl|ltr">`.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeStringify from "rehype-stringify";
import { visit, SKIP } from "unist-util-visit";
import type { Element, ElementContent, Root } from "hast";
import { strongDirection, type Direction } from "./bidi";
import { normalizeDisplayMath } from "./mathSteps";

function classList(node: Element): string[] {
  const cls = node.properties?.className;
  return Array.isArray(cls) ? cls.map(String) : typeof cls === "string" ? [cls] : [];
}

/** Depth-first search for the embedded MathML root. */
function findMath(node: Element): Element | null {
  if (node.tagName === "math") return node;
  for (const child of node.children) {
    if (child.type === "element") {
      const found = findMath(child);
      if (found) return found;
    }
  }
  return null;
}

/** Remove `<annotation>` (LaTeX source) — dead weight for Word. */
function stripAnnotations(math: Element): void {
  visit(math, "element", (node: Element, index, parent) => {
    if (node.tagName === "annotation" && parent && typeof index === "number") {
      parent.children.splice(index, 1);
      return [SKIP, index];
    }
  });
}

const WORD_STYLES: Record<string, string> = {
  table: "border-collapse:collapse",
  th: "border:1px solid #808080;padding:4px 10px;background:#f2f2f2",
  td: "border:1px solid #808080;padding:4px 10px",
  code: "font-family:Consolas,'Courier New',monospace",
  pre: "font-family:Consolas,'Courier New',monospace;background:#f5f5f5;padding:8px",
  blockquote: "border-inline-start:3px solid #808080;padding-inline-start:12px;margin-inline-start:0;color:#555555",
};

/** User-selectable styling for the paste payload. */
export interface WordStyleOptions {
  fontFamily?: string;
  fontSizePt?: number;
}

// Word ignores stylesheets on paste, so the font must ride inline on every
// text block. Headings scale from the base size (Word's own ratios, rounded).
const FONT_BLOCKS = ["p", "li", "td", "th", "blockquote"] as const;
const HEADING_SCALE: Record<string, number> = { h1: 1.75, h2: 1.5, h3: 1.25, h4: 1.1, h5: 1.0, h6: 0.9 };

function fontStylesFor(style: WordStyleOptions): Record<string, string> {
  const { fontFamily, fontSizePt } = style;
  if (!fontFamily && !fontSizePt) return {};
  const out: Record<string, string> = {};
  const font = fontFamily ? `font-family:'${fontFamily}'` : "";
  for (const tag of FONT_BLOCKS) {
    out[tag] = [font, fontSizePt ? `font-size:${fontSizePt}pt` : ""].filter(Boolean).join(";");
  }
  for (const [tag, scale] of Object.entries(HEADING_SCALE)) {
    out[tag] = [font, fontSizePt ? `font-size:${Math.round(fontSizePt * scale)}pt` : ""]
      .filter(Boolean)
      .join(";");
  }
  return out;
}

interface WordSanitizeOptions {
  direction: Direction;
  style?: WordStyleOptions;
}

/**
 * The core Word transform: MathML extraction, bidi isolation, Word-safe
 * styling, direction wrapper. Shared by the markdown pipeline (below) and
 * the rendered-HTML import path (htmlImport.ts).
 */
export function applyWordTransforms(tree: Root, direction: Direction, style: WordStyleOptions = {}): void {
    // Pass 1 — swap KaTeX output for bare MathML.
    visit(tree, "element", (node: Element, index, parent) => {
      if (!parent || typeof index !== "number") return;
      const classes = classList(node);

      if (classes.includes("katex-display")) {
        const math = findMath(node);
        if (math) {
          stripAnnotations(math);
          math.properties = { ...math.properties, display: "block" };
          parent.children[index] = math;
          return SKIP;
        }
      }

      if (classes.includes("katex")) {
        const math = findMath(node);
        if (math) {
          stripAnnotations(math);
          // LTR isolate: keeps the equation from scrambling the surrounding
          // RTL sentence when Word re-flows the paragraph.
          const isolate: Element = {
            type: "element",
            tagName: "span",
            properties: { dir: "ltr" },
            children: [math],
          };
          parent.children[index] = isolate;
          // Word's MathML→OMML importer swallows plain-space text nodes at
          // math-zone boundaries, gluing the equation to the adjacent word.
          // NBSP survives the import.
          const prev = parent.children[index - 1];
          const next = parent.children[index + 1];
          if (prev?.type === "text" && /\s$/.test(prev.value)) {
            prev.value = prev.value.replace(/\s+$/, " ");
          }
          if (next?.type === "text" && /^\s/.test(next.value)) {
            next.value = next.value.replace(/^\s+/, " ");
          }
          // Hebrew prefix glued to math with an ASCII hyphen (ל-$L_2$):
          // normalize to maqaf (U+05BE) — the correct Hebrew connector,
          // which also renders at full width where Word draws U+002D short.
          if (prev?.type === "text" && /[א-ת]-$/.test(prev.value)) {
            prev.value = prev.value.slice(0, -1) + "־";
          }
          return SKIP;
        }
      }
    });

    // Pass 2 — unwrap leftover remark-math containers (`<code class="math-inline">`,
    // `<pre>` around display math) so Word doesn't typeset equations as code.
    visit(tree, "element", (node: Element, index, parent) => {
      if (!parent || typeof index !== "number") return;
      const classes = classList(node);
      const isMathContainer =
        classes.includes("math-inline") ||
        classes.includes("math-display") ||
        classes.includes("language-math") ||
        (node.tagName === "pre" && node.children.some((c) => c.type === "element" && findMath(c) !== null));
      if (isMathContainer) {
        parent.children.splice(index, 1, ...node.children);
        return [SKIP, index];
      }
    });

    // Pass 2.5 — every math element declares its own LTR direction. The
    // wrapping <span dir="ltr"> is discarded when Word converts MathML to a
    // native math zone, so without this the zone inherits the paragraph's
    // RTL and Word mirrors punctuation (comma renders as a geresh-like ').
    visit(tree, "element", (node: Element) => {
      if (node.tagName === "math") {
        node.properties = { ...node.properties, dir: "ltr" };
      }
    });

    // Pass 2.55 — strip invisible operators: FUNCTION APPLICATION (U+2061,
    // emitted by KaTeX after \exp, \sin, …), INVISIBLE TIMES/SEPARATOR/PLUS
    // (U+2062..U+2064). Browsers render them zero-width; Word's math font
    // has no glyph and draws a tofu box inside the equation. Semantic-only
    // characters — dropping them changes nothing visually.
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "mo" && node.tagName !== "mtext") return;
      for (const child of node.children) {
        if (child.type === "text") {
          child.value = child.value.replace(/[⁡-⁤]/g, "");
        }
      }
      // An <mo> that held only an invisible operator is now empty — drop it.
      const isEmpty = node.children.every((c) => c.type === "text" && c.value === "");
      if (isEmpty && parent && typeof index === "number") {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
    });

    // Pass 2.6 — demote separator punctuation from operator to normal text.
    // When a pasted mrow is exactly fence…fence (e.g. \{a,b\}), Word's
    // importer builds a delimiter object (m:d) and absorbs the comma <mo>
    // as its SEPARATOR property, which Word then renders locale-aware — in
    // an RTL paragraph that comes out as a geresh-like mark plus an
    // injected space. A comma living in <mtext> is a normal-text run that
    // can never be claimed as a separator, so it keeps its own glyph.
    // (dir="ltr" on <math> alone did not prevent this; verified in Word.)
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "mo") return;
      const only = node.children.length === 1 ? node.children[0] : null;
      if (only?.type === "text" && (only.value === "," || only.value === ";")) {
        node.tagName = "mtext";
        node.properties = {}; // drop separator="true" and friends
      }
    });

    // Pass 3 — inline styles (Word ignores classes/stylesheets on paste).
    // User font/size styling merges with the structural styles.
    const fontStyles = fontStylesFor(style);
    visit(tree, "element", (node: Element) => {
      const parts = [WORD_STYLES[node.tagName], fontStyles[node.tagName]].filter(Boolean);
      if (parts.length > 0) {
        node.properties = { ...node.properties, style: parts.join(";") };
      }
    });

    // Pass 3.5 — per-block direction. One global dir breaks mixed documents:
    // an English section inside a majority-Hebrew doc would paste
    // right-aligned with flipped punctuation. Each text block gets its own
    // explicit dir from its own prose (math subtrees excluded — their Latin
    // letters would skew the vote). Blocks with no strong characters inherit
    // the document direction from the wrapper.
    const DIR_BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "td", "th"]);
    const proseOf = (node: Element): string => {
      let out = "";
      visit(node, (child, _i, parent) => {
        if (child.type === "element" && (child as Element).tagName === "math") return SKIP;
        if (child.type === "text" && parent?.type === "element") out += child.value;
      });
      return out;
    };
    visit(tree, "element", (node: Element) => {
      if (!DIR_BLOCKS.has(node.tagName)) return;
      const dir = strongDirection(proseOf(node));
      if (dir) {
        node.properties = { ...node.properties, dir };
      }
    });

    // Pass 4 — wrap everything in a direction-bearing root.
    const wrapper: Element = {
      type: "element",
      tagName: "div",
      properties: { dir: direction },
      children: tree.children.filter((c): c is ElementContent => c.type !== "doctype"),
    };
    tree.children = [wrapper];
}

/** Rehype plugin form of the transform, for the unified pipeline. */
function rehypeWordSanitize({ direction, style }: WordSanitizeOptions) {
  return (tree: Root) => applyWordTransforms(tree, direction, style);
}

export async function buildWordHtml(
  markdown: string,
  direction: Direction,
  style: WordStyleOptions = {},
): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeKatex, { strict: false })
    .use(rehypeWordSanitize, { direction, style })
    .use(rehypeStringify)
    .process(normalizeDisplayMath(markdown));
  return String(file);
}
