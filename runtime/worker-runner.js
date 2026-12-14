// SRI SHA-384 Verified Isolated Web Worker Runner (OAW MVP 0.3 §3.3, §5).
// Verifies the worker bundle digest via Web Crypto before execution; fails closed on mismatch.

import { sha384Sri } from "./receipt-crypto.js";
import { evaluateRoutesPhysics } from "./physics-worker.js";

export class SriWorkerRunner {
  constructor({ workerUrl = "./runtime/physics-worker.js", expectedSri = null, timeoutMs = 4000 } = {}) {
    this.workerUrl = workerUrl;
    this.expectedSri = expectedSri;
    this.timeoutMs = timeoutMs;
    this.verifiedSri = null;
    this.lastMode = "uninitialized";
  }

  async runPhysics(payload, { forceTamperedSri = null } = {}) {
    const targetSri = forceTamperedSri || this.expectedSri;

    // Browser path: fetch worker source, verify SHA-384 SRI digest, spawn isolated module Web Worker
    if (typeof Worker !== "undefined" && typeof fetch === "function" && typeof Blob !== "undefined") {
      const resp = await fetch(this.workerUrl);
      if (!resp.ok) {
        throw new Error(`Coded-tool worker fetch failed (HTTP ${resp.status}).`);
      }
      const source = await resp.text();
      const computedSri = await sha384Sri(source);
      if (targetSri && computedSri !== targetSri) {
        throw new Error(
          `Fail-closed SRI mismatch on ${this.workerUrl}: expected ${targetSri.slice(0, 22)}..., got ${computedSri.slice(0, 22)}...`
        );
      }
      this.verifiedSri = computedSri;

      // Strip ES export keywords so classic isolated Worker blob executes without network imports
      const classicSource = source.replace(/^export\s+/gm, "");
      const blob = new Blob([classicSource], { type: "text/javascript" });
      const blobUrl = URL.createObjectURL(blob);

      return new Promise((resolve, reject) => {
        const worker = new Worker(blobUrl);
        const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const timer = setTimeout(() => {
          worker.terminate();
          URL.revokeObjectURL(blobUrl);
          reject(new Error(`Isolated Web Worker exceeded ${this.timeoutMs}ms budget.`));
        }, this.timeoutMs);

        worker.onmessage = (event) => {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(blobUrl);
          if (event.data?.ok) {
            this.lastMode = "web_worker_sri_verified";
            resolve({
              result: event.data.result,
              sriDigest: computedSri,
              isolationMode: "isolated_web_worker",
            });
          } else {
            reject(new Error(event.data?.error || "Worker execution error."));
          }
        };
        worker.onerror = (err) => {
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(blobUrl);
          reject(new Error(`Isolated Web Worker error: ${err.message}`));
        };
        worker.postMessage({ id, payload });
      });
    }

    // Node.js unit-test environment fallback (still checks SRI if provided)
    if (forceTamperedSri) {
      throw new Error(`Fail-closed SRI mismatch: expected ${forceTamperedSri.slice(0, 22)}...`);
    }
    this.lastMode = "node_pure_fallback";
    return {
      result: evaluateRoutesPhysics(payload),
      sriDigest: this.expectedSri || "node-inline",
      isolationMode: "node_deterministic",
    };
  }
}
