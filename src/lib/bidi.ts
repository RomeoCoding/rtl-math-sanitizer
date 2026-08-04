/**
 * Bidi (bidirectional text) utilities.
 *
 * Direction detection deliberately strips math segments first: LaTeX is full
 * of strong-LTR Latin letters, and three equations inside a two-sentence
 * Hebrew paragraph would flip a naive character counter to "ltr".
 */

export type Direction = "ltr" | "rtl";

// Display math first ($$...$$), then inline ($...$) — order matters so the
// inline pattern never eats half of a display block.
const DISPLAY_MATH = /\$\$[\s\S]*?\$\$/g;
const INLINE_MATH = /\$[^$\n]+\$/g;
// Fenced/inline code is also LTR noise (variable names, keywords).
const FENCED_CODE = /```[\s\S]*?```/g;
const INLINE_CODE = /`[^`\n]+`/g;

// Strong RTL: Hebrew, Arabic (+supplements), Arabic presentation forms.
const RTL_CHARS =
  /[֐-׿؀-ۿݐ-ݿࢠ-ࣿיִ-ﭏﭐ-﷿ﹰ-﻿]/g;
// Strong LTR: Latin letters (basic + extended).
const LTR_CHARS = /[A-Za-zÀ-ɏ]/g;

export function stripMathSegments(text: string): string {
  return text
    .replace(FENCED_CODE, " ")
    .replace(DISPLAY_MATH, " ")
    .replace(INLINE_MATH, " ")
    .replace(INLINE_CODE, " ");
}

/**
 * Direction from strong characters only; null when the text has none
 * (numbers/punctuation-only blocks should inherit their container).
 */
export function strongDirection(text: string): Direction | null {
  const rtl = (text.match(RTL_CHARS) ?? []).length;
  const ltr = (text.match(LTR_CHARS) ?? []).length;
  if (rtl === 0 && ltr === 0) return null;
  if (rtl === 0) return "ltr";
  // Not a strict majority: Hebrew/Arabic prose routinely quotes English
  // terms, so substantial RTL presence (≥30% of strong characters) means
  // the text is RTL-primary. Below that it's LTR text citing RTL.
  return rtl / (rtl + ltr) >= 0.3 ? "rtl" : "ltr";
}

export function detectDirection(text: string): Direction {
  return strongDirection(stripMathSegments(text)) ?? "ltr";
}
