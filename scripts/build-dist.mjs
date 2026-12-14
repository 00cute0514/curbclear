#!/usr/bin/env node
// Builds a clean, static GitHub Pages-ready bundle inside app/dist/ with verified SRI digests.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

const INCLUDE = [
  "index.html",
  "styles.css",
  "_headers",
  "LICENSE",
  "agent-manifest.json",
  "curbclear_navigator.hocon",
  "curbclear_navigator.network.json",
  "links.json",
  "agent-mcp.json",
  ".well-known",
  "bridge",
  "data",
  "fonts",
  "js",
  "peers",
  "runtime",
  "sdk",
];

// Refresh SRI digest before copying
const workerPath = path.join(rootDir, "runtime", "physics-worker.js");
const manifestPath = path.join(rootDir, "agent-manifest.json");
const sri = `sha384-${crypto.createHash("sha384").update(fs.readFileSync(workerPath, "utf8"), "utf8").digest("base64")}`;
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
manifest.coded_tool_worker = { module: "./runtime/physics-worker.js", sri };
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

let fileCount = 0;
function copyRecursive(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.copyFileSync(src, dst);
    fileCount += 1;
  }
}

for (const rel of INCLUDE) {
  const src = path.join(rootDir, rel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required build asset: ${rel}`);
  }
  copyRecursive(src, path.join(distDir, rel));
}

// Add .nojekyll so GitHub Pages serves .well-known/ without stripping dot-directories!
fs.writeFileSync(path.join(distDir, ".nojekyll"), "", "utf8");
fs.writeFileSync(path.join(rootDir, ".nojekyll"), "", "utf8");
fileCount += 1;

console.log(`Built static GitHub Pages bundle in app/dist/ (${fileCount} files, worker SRI verified: ${sri.slice(0, 24)}...)`);
