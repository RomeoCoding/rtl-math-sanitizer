/**
 * Markdown formatting operations for a plain <textarea> — pure functions over
 * (text, selectionStart, selectionEnd) so the toolbar stays fully testable.
 */

export interface FormatResult {
  text: string;
  selStart: number;
  selEnd: number;
}

const HEADING_OR_LIST = /^(#{1,6} |- |\* |\d+\. )/;

/**
 * Wrap the selection in symmetric markers (**, *, `, $). Toggles: if the
 * selection is already wrapped, the markers are removed instead. With an
 * empty selection a placeholder is inserted and left selected.
 */
export function wrapSelection(
  text: string,
  selStart: number,
  selEnd: number,
  marker: string,
  placeholder = "text",
): FormatResult {
  const m = marker.length;

  // Toggle off: markers sit immediately outside the selection.
  if (
    text.slice(selStart - m, selStart) === marker &&
    text.slice(selEnd, selEnd + m) === marker
  ) {
    const inner = text.slice(selStart, selEnd);
    return {
      text: text.slice(0, selStart - m) + inner + text.slice(selEnd + m),
      selStart: selStart - m,
      selEnd: selEnd - m,
    };
  }

  const selected = text.slice(selStart, selEnd) || placeholder;
  const next = text.slice(0, selStart) + marker + selected + marker + text.slice(selEnd);
  return {
    text: next,
    selStart: selStart + m,
    selEnd: selStart + m + selected.length,
  };
}

/**
 * Toggle a line prefix (heading "## ", list "- ") on every line touched by
 * the selection. Headings replace an existing different-level prefix rather
 * than stacking. If ALL touched lines already carry the prefix, it is removed.
 */
export function toggleLinePrefix(
  text: string,
  selStart: number,
  selEnd: number,
  prefix: string,
): FormatResult {
  const lineStart = text.lastIndexOf("\n", selStart - 1) + 1;
  let lineEnd = text.indexOf("\n", selEnd);
  if (lineEnd === -1) lineEnd = text.length;

  const block = text.slice(lineStart, lineEnd);
  const lines = block.split("\n");

  const allPrefixed = lines.every((l) => l.startsWith(prefix));
  const nextLines = lines.map((l) => {
    if (allPrefixed) return l.slice(prefix.length);
    // Swap an existing heading/list prefix instead of stacking prefixes.
    const stripped = l.replace(HEADING_OR_LIST, "");
    return prefix + stripped;
  });

  const nextBlock = nextLines.join("\n");
  const next = text.slice(0, lineStart) + nextBlock + text.slice(lineEnd);
  const delta = nextBlock.length - block.length;
  return {
    text: next,
    selStart: Math.max(lineStart, selStart + (allPrefixed ? -prefix.length : prefix.length)),
    selEnd: Math.max(lineStart, selEnd + delta),
  };
}
