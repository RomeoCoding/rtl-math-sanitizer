/**
 * Popup controller. The textarea is the single source of truth; the preview,
 * direction badge, and Word payload all derive from it.
 *
 * "Less" collapses intermediate derivation steps locally (regex/structure
 * detection in mathSteps.ts). "More" restores the original — or, when
 * nothing is collapsed, asks the backend to elaborate (mock in api.ts).
 */

import { renderPreviewHtml } from "../lib/preview";
import { buildWordHtml, type WordStyleOptions } from "../lib/wordExport";
import { buildDocsHtml } from "../lib/docsExport";
import { buildExcelExport, countTables } from "../lib/excelExport";
import { sanitizeRenderedHtml } from "../lib/htmlImport";
import { collapseMathSteps, countCollapsibleSteps } from "../lib/mathSteps";
import { wrapSelection, toggleLinePrefix } from "../lib/mdFormat";
import { detectDirection, type Direction } from "../lib/bidi";
import { copyForWord } from "../lib/clipboard";
import { humanizeText, elaborateMathSteps } from "./api";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const input = $<HTMLTextAreaElement>("input");
const preview = $<HTMLDivElement>("preview");
const dirBadge = $<HTMLSpanElement>("dir-badge");
const charCount = $<HTMLSpanElement>("char-count");
const stepsInfo = $<HTMLSpanElement>("steps-info");
const humanizeBtn = $<HTMLButtonElement>("humanize-btn");
const moreBtn = $<HTMLButtonElement>("steps-more");
const lessBtn = $<HTMLButtonElement>("steps-less");
const copyBtn = $<HTMLButtonElement>("copy-btn");
const fontFamilySel = $<HTMLSelectElement>("font-family");
const fontSizeSel = $<HTMLSelectElement>("font-size");
const editedBadge = $<HTMLSpanElement>("edited-badge");

let direction: Direction = "ltr";
// When collapsed, we keep the full text to restore on "More".
let expandedSource: string | null = null;
// True once the user has hand-edited the proof: copy then serializes the
// edited preview (via the rendered-HTML sanitizer) instead of the textarea.
let previewDirty = false;

// ————— Paste target + style settings (persisted) —————

type PasteTarget = "word" | "docs" | "excel";
let target: PasteTarget = "word";

const TARGET_LABEL: Record<PasteTarget, string> = {
  word: "Copy for MS Word",
  docs: "Copy for Google Docs",
  excel: "Copy tables for Excel",
};

const SETTINGS_KEY = "word-style";

function loadSettings(): void {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as { fontFamily?: string; fontSizePt?: number; target?: PasteTarget };
    fontFamilySel.value = s.fontFamily ?? "";
    fontSizeSel.value = s.fontSizePt ? String(s.fontSizePt) : "";
    if (s.target === "word" || s.target === "docs" || s.target === "excel") target = s.target;
  } catch {
    // Corrupt settings are not worth breaking the popup over.
  }
}

function currentStyle(): WordStyleOptions {
  return {
    fontFamily: fontFamilySel.value || undefined,
    fontSizePt: fontSizeSel.value ? Number(fontSizeSel.value) : undefined,
  };
}

function saveSettings(): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...currentStyle(), target }));
}

/** Sync the segmented control, copy label, and style-select availability. */
async function applyTargetUI(): Promise<void> {
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".target")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.target === target));
  }
  const label = copyBtn.querySelector<HTMLSpanElement>(".copy-label")!;
  if (target === "excel") {
    const n = await countTables(input.value);
    label.textContent = n > 0 ? `${TARGET_LABEL.excel} (${n})` : "No tables to copy";
    copyBtn.disabled = n === 0;
    // Excel ignores document fonts on paste — selects don't apply.
    fontFamilySel.disabled = true;
    fontSizeSel.disabled = true;
  } else {
    label.textContent = TARGET_LABEL[target];
    copyBtn.disabled = false;
    fontFamilySel.disabled = false;
    fontSizeSel.disabled = false;
  }
}

/**
 * Render pipeline output into the preview. The pipeline never parses raw
 * user HTML (no rehype-raw), so its output is markup we generated ourselves;
 * DOMParser + replaceChildren keeps the insertion explicit and reviewable.
 */
function setPreviewContent(html: string): void {
  const doc = new DOMParser().parseFromString(html, "text/html");
  preview.replaceChildren(...doc.body.childNodes);
}

let renderTimer: number | undefined;

function scheduleRender(): void {
  window.clearTimeout(renderTimer);
  renderTimer = window.setTimeout(render, 180);
}

function setPreviewDirty(dirty: boolean): void {
  previewDirty = dirty;
  editedBadge.hidden = !dirty;
}

async function render(): Promise<void> {
  const text = input.value;
  charCount.textContent = `${text.length} chars`;
  setPreviewDirty(false); // re-render supersedes hand edits

  const result = await renderPreviewHtml(text);
  direction = result.direction;
  setPreviewContent(result.html);
  preview.dir = direction;

  dirBadge.textContent = direction.toUpperCase();
  dirBadge.dataset.dir = direction;

  updateStepButtons();
  await applyTargetUI();
}

function updateStepButtons(): void {
  if (expandedSource !== null) {
    lessBtn.disabled = true;
    moreBtn.disabled = false;
    stepsInfo.textContent = "steps hidden";
    return;
  }
  const collapsible = countCollapsibleSteps(input.value);
  lessBtn.disabled = collapsible === 0;
  moreBtn.disabled = false;
  stepsInfo.textContent = collapsible > 0 ? `${collapsible} collapsible` : "";
}

function setText(text: string): void {
  input.value = text;
  void render();
}

async function withLoading(btn: HTMLButtonElement, task: () => Promise<void>): Promise<void> {
  btn.classList.add("loading");
  btn.disabled = true;
  try {
    await task();
  } finally {
    btn.classList.remove("loading");
    btn.disabled = false;
  }
}

// ————— Events —————

input.addEventListener("input", () => {
  expandedSource = null; // manual edits invalidate the collapse cache
  scheduleRender();
});

// Formatting toolbar: pure text ops from mdFormat.ts applied to the
// textarea selection; focus and selection are restored after each op.
function applyTool(btn: HTMLButtonElement): void {
  const { wrap, ph, prefix } = btn.dataset;
  const { selectionStart, selectionEnd, value } = input;
  const r = wrap
    ? wrapSelection(value, selectionStart, selectionEnd, wrap, ph)
    : toggleLinePrefix(value, selectionStart, selectionEnd, prefix!);
  input.value = r.text;
  input.focus();
  input.setSelectionRange(r.selStart, r.selEnd);
  expandedSource = null;
  scheduleRender();
}

for (const btn of document.querySelectorAll<HTMLButtonElement>(".tool")) {
  // mousedown+preventDefault keeps the textarea selection alive through the click.
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  btn.addEventListener("click", () => applyTool(btn));
}

input.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  const marker = key === "b" ? "**" : key === "i" ? "*" : null;
  if (!marker) return;
  e.preventDefault();
  const r = wrapSelection(input.value, input.selectionStart, input.selectionEnd, marker, key === "b" ? "bold" : "italic");
  input.value = r.text;
  input.setSelectionRange(r.selStart, r.selEnd);
  expandedSource = null;
  scheduleRender();
});

// Editable proof: hand edits switch the copy source to the preview DOM.
preview.addEventListener("input", () => setPreviewDirty(true));

for (const sel of [fontFamilySel, fontSizeSel]) {
  sel.addEventListener("change", saveSettings);
}

for (const btn of document.querySelectorAll<HTMLButtonElement>(".target")) {
  btn.addEventListener("click", () => {
    target = btn.dataset.target as PasteTarget;
    saveSettings();
    void applyTargetUI();
  });
}

humanizeBtn.addEventListener("click", () =>
  withLoading(humanizeBtn, async () => {
    setText(await humanizeText(input.value)); // mock — see api.ts TODO
  }),
);

lessBtn.addEventListener("click", () => {
  const { text, hiddenCount } = collapseMathSteps(input.value);
  if (hiddenCount === 0) return;
  expandedSource = input.value;
  setText(text);
});

moreBtn.addEventListener("click", () =>
  withLoading(moreBtn, async () => {
    if (expandedSource !== null) {
      // Local restore — no backend needed.
      setText(expandedSource);
      expandedSource = null;
      return;
    }
    // Fully expanded already: ask the backend for a richer derivation.
    setText(await elaborateMathSteps(input.value)); // mock — see api.ts TODO
  }),
);

copyBtn.addEventListener("click", async () => {
  const label = copyBtn.querySelector<HTMLSpanElement>(".copy-label")!;
  try {
    const text = input.value;
    const dir = detectDirection(text);
    let html: string;
    let plain: string;

    if (target === "excel") {
      const excel = await buildExcelExport(text);
      html = excel.html;
      plain = excel.tsv; // Excel's native plain-text format
    } else if (target === "docs") {
      // Hand-edited proofs contain MathML the Docs path can't consume —
      // Docs copies always derive from the source text.
      html = await buildDocsHtml(text, dir, currentStyle());
      plain = text;
    } else if (previewDirty) {
      // Word + hand-edited proof: serialize the preview DOM through the
      // same sanitizer the content script uses for rendered LLM pages.
      const result = sanitizeRenderedHtml(preview.innerHTML, currentStyle());
      html = result.html;
      plain = result.plainText;
    } else {
      html = await buildWordHtml(text, dir, currentStyle());
      plain = text;
    }

    await copyForWord(html, plain);
    copyBtn.classList.add("success");
    label.textContent = "Copied ✓";
  } catch (err) {
    console.error("[rtl-math-sanitizer]", err);
    copyBtn.classList.add("failure");
    label.textContent = "Copy failed";
  }
  setTimeout(() => {
    copyBtn.classList.remove("success", "failure");
    void applyTargetUI();
  }, 2000);
});

// ————— Boot —————

loadSettings();
input.focus(); // popup opens ready for an immediate paste
void render();
