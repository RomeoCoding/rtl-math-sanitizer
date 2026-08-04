/**
 * Injected on context-menu click (esbuild wraps this in an IIFE, so repeated
 * injections are safe). Capture → route → sanitize → copy → toast.
 *
 * Routing:
 *  - Selection already contains typeset math (KaTeX/MathJax) → sanitize the
 *    rendered HTML directly, extracting the embedded MathML.
 *  - Plain-text selection that smells like markdown/LaTeX → run the full
 *    remark/rehype pipeline.
 *  - Anything else → still sanitized (chrome stripped, direction wrapped).
 */

import { containsRenderedMath, sanitizeRenderedHtml } from "../lib/htmlImport";
import { buildWordHtml } from "../lib/wordExport";
import { detectDirection } from "../lib/bidi";
import { copyForWord } from "../lib/clipboard";

const TOAST_ID = "rtl-math-sanitizer-toast";

function toast(message: string, ok: boolean): void {
  document.getElementById(TOAST_ID)?.remove();
  const el = document.createElement("div");
  el.id = TOAST_ID;
  el.textContent = message;
  el.setAttribute(
    "style",
    [
      "position:fixed",
      "bottom:24px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:2147483647",
      `background:${ok ? "#14532d" : "#7f1d1d"}`,
      "color:#f0fdf4",
      "font:600 14px/1.4 system-ui,sans-serif",
      "padding:10px 18px",
      "border-radius:999px",
      "box-shadow:0 8px 24px rgba(0,0,0,.35)",
      "transition:opacity .3s",
      "direction:ltr",
    ].join(";"),
  );
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 350);
  }, 2200);
}

function captureSelection(): { html: string; text: string } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const container = document.createElement("div");
  for (let i = 0; i < sel.rangeCount; i++) {
    container.appendChild(sel.getRangeAt(i).cloneContents());
  }
  return { html: container.innerHTML, text: sel.toString() };
}

/** Heuristic: does raw text carry markdown/LaTeX worth re-rendering? */
function looksLikeMarkdown(text: string): boolean {
  return /\$[^$\n]+\$|\\\(|\\\[|^#{1,6}\s|^\s*[-*]\s|\*\*[^*]+\*\*|```/m.test(text);
}

async function run(): Promise<void> {
  const captured = captureSelection();
  if (!captured) {
    toast("Nothing selected — highlight some text first", false);
    return;
  }

  try {
    let html: string;
    let plain: string;
    let direction: string;

    if (containsRenderedMath(captured.html)) {
      const result = sanitizeRenderedHtml(captured.html);
      ({ html, plainText: plain, direction } = result);
    } else if (looksLikeMarkdown(captured.text)) {
      const dir = detectDirection(captured.text);
      html = await buildWordHtml(captured.text, dir);
      plain = captured.text;
      direction = dir;
    } else {
      const result = sanitizeRenderedHtml(captured.html);
      ({ html, plainText: plain, direction } = result);
    }

    await copyForWord(html, plain);
    toast(`Copied for Word ✓  (${direction.toUpperCase()}, equations → MathML)`, true);
  } catch (err) {
    console.error("[rtl-math-sanitizer]", err);
    toast("Copy failed — see console for details", false);
  }
}

void run();
