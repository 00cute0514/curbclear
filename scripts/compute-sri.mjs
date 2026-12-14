#!/usr/bin/env node
// Computes or verifies SHA-384 Subresource Integrity digest for runtime/physics-worker.js.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = path.join(rootDir, "runtime", "physics-worker.js");
const manifestPath = path.join(rootDir, "agent-manifest.json");

const workerSource = fs.readFileSync(workerPath, "utf8");
const hash = crypto.createHash("sha384").update(workerSource, "utf8").digest("base64");
const sri = `sha384-${hash}`;

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const mode = process.argv.includes("--check") ? "check" : "write";

if (mode === "check") {
  if (manifest.coded_tool_worker?.sri !== sri) {
    console.error(`SRI MISMATCH: manifest has "${manifest.coded_tool_worker?.sri}", computed "${sri}".`);
    process.exit(1);
  }
  console.log(`OK: worker SRI verified (${sri})`);
} else {
  manifest.coded_tool_worker = {
    module: "./runtime/physics-worker.js",
    sri,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`UPDATED agent-manifest.json coded_tool_worker.sri => ${sri}`);
}
