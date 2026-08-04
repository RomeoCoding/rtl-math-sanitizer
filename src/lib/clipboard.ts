/**
 * Rich-clipboard writer. Word reads the `text/html` flavor; everything else
 * (plain editors) falls back to `text/plain`.
 *
 * Primary path: async Clipboard API. Fallback: a one-shot `copy` event
 * interceptor + execCommand — still the most reliable way to write HTML to
 * the clipboard from a content script outside a "secure" focus state.
 */

export type CopyMethod = "clipboard-api" | "exec-command";

export async function copyForWord(html: string, plainText: string): Promise<CopyMethod> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plainText], { type: "text/plain" }),
        }),
      ]);
      return "clipboard-api";
    } catch {
      // Focus/permission hiccup — fall through to the legacy path.
    }
  }

  const handler = (e: ClipboardEvent) => {
    e.preventDefault();
    e.clipboardData?.setData("text/html", html);
    e.clipboardData?.setData("text/plain", plainText);
  };
  document.addEventListener("copy", handler);
  try {
    const ok = document.execCommand("copy");
    if (!ok) throw new Error("execCommand('copy') was rejected");
    return "exec-command";
  } finally {
    document.removeEventListener("copy", handler);
  }
}
