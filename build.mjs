/**
 * Extension build: three esbuild bundles + static assets → dist/.
 * Load dist/ as an unpacked extension (chrome://extensions → Developer mode).
 */
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";

const outdir = "dist";
rmSync(outdir, { recursive: true, force: true });
mkdirSync(`${outdir}/vendor`, { recursive: true });

const common = {
  bundle: true,
  format: "iife", // content scripts can't be ES modules; iife also makes re-injection safe
  minify: true,
  target: "chrome110",
  logLevel: "info",
};

await Promise.all([
  build({ ...common, entryPoints: ["src/extension/background.ts"], outfile: `${outdir}/background.js` }),
  build({ ...common, entryPoints: ["src/extension/content.ts"], outfile: `${outdir}/content.js` }),
  build({ ...common, entryPoints: ["src/extension/popup.ts"], outfile: `${outdir}/popup.js` }),
]);

// Static assets
cpSync("src/extension/manifest.json", `${outdir}/manifest.json`);
cpSync("src/extension/popup.html", `${outdir}/popup.html`);
cpSync("src/extension/popup.css", `${outdir}/popup.css`);

// KaTeX styles + fonts for the popup preview (css references ./fonts/)
cpSync("node_modules/katex/dist/katex.min.css", `${outdir}/vendor/katex.min.css`);
cpSync("node_modules/katex/dist/fonts", `${outdir}/vendor/fonts`, { recursive: true });

// Icons (generated separately — see scripts/icon.html)
try {
  cpSync("src/extension/icons", `${outdir}/icons`, { recursive: true });
} catch {
  console.warn("! icons missing — generate them before packaging for the Web Store");
}

console.log("✓ built to dist/");
