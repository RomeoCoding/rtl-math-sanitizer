# RTL & Math Clipboard Sanitizer

Chrome/Edge extension (Manifest V3) for copying LLM answers that mix **Arabic/Hebrew prose with Markdown + LaTeX** into **Microsoft Word** — with native equations and correct reading order.

## Why

Pasting mixed RTL + math content from ChatGPT/Claude into Word breaks reading order, scrambles inline equations, and drops block math. Word *does* convert raw MathML into native (OMML) equations on paste — but LLM sites put KaTeX's visual HTML on the clipboard, not MathML. This extension fixes the payload.

## Install (unpacked)

```
npm install
npm run build
```

Then `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `dist/` folder.

## Two ways to use it

1. **Popup** (toolbar icon): paste raw Markdown+LaTeX, see a live proof, pick a target, copy.
   - **Three paste targets**: **Word** (native equations via MathML→OMML) · **Google Docs** (equations as Unicode math text — `x²`, `τₘ`, `∑` — because Docs accepts neither MathML nor LaTeX) · **Excel** (tables only: numbers stay numbers, Hebrew/Arabic cells get per-cell RTL, TSV fallback).
   - **Formatting toolbar**: bold / italic / H1 / H2 / bullets / inline & display math on the selection (Ctrl+B / Ctrl+I).
   - **Word output styling**: font family + base size for the paste payload (headings scale automatically); persisted across sessions.
   - **Editable proof**: click into the preview and edit it directly — the copy then serializes your edited version (badge shows "copying edited proof"; typing in the source resets it).
2. **Context menu**: select an answer on ChatGPT/Claude/Gemini → right-click → **Copy for MS Word (RTL + Math)**. Works on already-rendered math (KaTeX and MathJax v3 assistive MathML).

Paste into Word with default paste (Ctrl+V, "Keep Source Formatting").

## What the payload contains

- `text/html` wrapped in `<div dir="rtl">` (auto-detected; math/code excluded from detection)
- Every equation as bare **MathML** (`display="block"` for display math, `dir="ltr"`) — Word converts to native equations
- Inline equations wrapped in `<span dir="ltr">` isolates so they don't scramble RTL sentences
- Boundary spaces around inline math become NBSP (Word's importer swallows plain spaces at math-zone edges)
- Comma/semicolon operators demoted to `<mtext>` (otherwise Word absorbs them as locale-formatted delimiter separators → geresh-like marks in RTL paragraphs)
- ASCII hyphen between a Hebrew letter and an equation normalized to maqaf (`ל-$L_2$` → `ל־`)
- Inline styles only (Word ignores classes); `text/plain` fallback carries the original markdown

## Wiring your backend

Both action-bar features are mocked in [`src/extension/api.ts`](src/extension/api.ts) — each has a `// TODO` with a fetch example:

- `humanizeText(text)` — the **Humanize Text** button
- `elaborateMathSteps(text)` — **Math steps: More** when nothing is collapsed (**Less** collapses derivations locally, no backend needed)

## Development

```
npm test          # vitest — 40 tests over the pure logic in src/lib/
npm run typecheck # tsc --noEmit
npm run build     # esbuild → dist/
```

`src/lib/` is framework-free TypeScript (no DOM, no chrome.*) — portable to a web app or Word add-in as-is. `scripts/test-page.html` is a fake ChatGPT answer for manually exercising the content script; `scripts/icon.html` is the icon source.
