/**
 * Detects and collapses "intermediate derivation steps" in LLM math output.
 *
 * Two structural patterns cover almost all LLM derivations:
 *  1. One display block with many `\\`-separated lines (aligned/align/gather
 *     environments, or a bare multi-line block).
 *  2. A run of 3+ consecutive `$$...$$` blocks separated only by blank lines.
 *
 * Collapsing keeps the FIRST and LAST step (problem statement + result) and
 * replaces the middle with a `\vdots` marker — the shape a textbook uses.
 */

export interface CollapseResult {
  text: string;
  hiddenCount: number;
}

/**
 * remark-math only treats `$$...$$` as DISPLAY math when the fences sit on
 * their own lines; LLMs constantly emit the single-line form. Normalize
 * standalone single-line blocks so they render as true block equations.
 */
export function normalizeDisplayMath(markdown: string): string {
  return markdown.replace(/^[ \t]*\$\$([^$\n]+?)\$\$[ \t]*$/gm, "$$$$\n$1\n$$$$");
}

const ENV_RE = /\\begin\{(aligned|align\*?|gather\*?|array|cases|split)\}([\s\S]*?)\\end\{\1\}/;

/** Split LaTeX body into logical lines on `\\` row breaks. */
function splitRows(body: string): string[] {
  return body
    .split(/\\\\/)
    .map((row) => row.trim())
    .filter((row) => row.length > 0);
}

function collapseRows(rows: string[]): { rows: string[]; hidden: number } {
  // Need at least 4 rows for a collapse to actually shorten anything.
  if (rows.length < 4) return { rows, hidden: 0 };
  return {
    rows: [rows[0], "\\vdots", rows[rows.length - 1]],
    hidden: rows.length - 2,
  };
}

/** Collapse the interior of a single $$...$$ block. Returns null if untouched. */
function collapseBlock(inner: string): { inner: string; hidden: number } | null {
  const env = inner.match(ENV_RE);
  if (env) {
    const [, name, body] = env;
    const { rows, hidden } = collapseRows(splitRows(body));
    if (hidden === 0) return null;
    const rebuilt = `\\begin{${name}}\n${rows.join(" \\\\\n")}\n\\end{${name}}`;
    return { inner: inner.replace(ENV_RE, rebuilt), hidden };
  }
  const { rows, hidden } = collapseRows(splitRows(inner));
  if (hidden === 0) return null;
  return { inner: rows.join(" \\\\\n"), hidden };
}

export function collapseMathSteps(markdown: string): CollapseResult {
  let hiddenCount = 0;

  // Pass 1: collapse multi-line interiors of individual display blocks.
  let text = markdown.replace(/\$\$([\s\S]*?)\$\$/g, (whole, inner: string) => {
    const result = collapseBlock(inner);
    if (!result) return whole;
    hiddenCount += result.hidden;
    return `$$\n${result.inner.trim()}\n$$`;
  });

  // Pass 2: collapse runs of 3+ consecutive display blocks (blank-line
  // separated) down to first + vdots + last.
  const RUN_RE = /(?:\$\$[\s\S]*?\$\$)(?:\s*\n\s*\n\s*\$\$[\s\S]*?\$\$){2,}/g;
  text = text.replace(RUN_RE, (run) => {
    const blocks = run.match(/\$\$[\s\S]*?\$\$/g) ?? [];
    if (blocks.length < 3) return run;
    hiddenCount += blocks.length - 2;
    return [blocks[0], "$$\\vdots$$", blocks[blocks.length - 1]].join("\n\n");
  });

  return { text, hiddenCount };
}

/** How many steps WOULD be hidden — used to enable/disable the Less button. */
export function countCollapsibleSteps(markdown: string): number {
  return collapseMathSteps(markdown).hiddenCount;
}
