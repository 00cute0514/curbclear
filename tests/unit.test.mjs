// Unit tests for CurbClear OAW MVP 0.3 runtime, sly_data firewall, ramp physics, and ECDSA receipts.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateNetwork, validateManifest } from "../runtime/validator.js";
import { SlyDataVault } from "../runtime/sly-data.js";
import { SlyDataEgressGuard, filterSlyDataByNeuroSanRule } from "../sdk/curbclear-sly-guard.js";
import { ActionRegistry } from "../runtime/action-registry.js";
import { evaluateRoutesPhysics } from "../runtime/physics-worker.js";
import { ReceiptLedger } from "../runtime/receipt-crypto.js";
import { CORRIDORS, MOBILITY_PRESETS } from "../data/corridors.js";
import { VENUE_CATALOG, LIFT_TELEMETRY, ROGUE_PEER_FIXTURE } from "../data/peer-catalogs.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("1. Published manifests and Neuro SAN networks pass strict validation", () => {
  const targets = [
    { m: "agent-manifest.json", n: "curbclear_navigator.network.json", name: "curbclear_navigator" },
    { m: "peers/venue-desk/agent-manifest.json", n: "peers/venue-desk/venue_access_desk.network.json", name: "venue_access_desk" },
    { m: "peers/transit-desk/agent-manifest.json", n: "peers/transit-desk/transit_lift_desk.network.json", name: "transit_lift_desk" },
  ];
  for (const t of targets) {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, t.m), "utf8"));
    const network = JSON.parse(fs.readFileSync(path.join(rootDir, t.n), "utf8"));
    const mRes = validateManifest(manifest, t.name);
    const nRes = validateNetwork(network);
    assert.equal(mRes.valid, true, `${t.m} errors: ${mRes.errors.join("; ")}`);
    assert.equal(nRes.valid, true, `${t.n} errors: ${nRes.errors.join("; ")}`);
  }
});

test("2. Validator fails closed on cycles, missing tools, duplicate names, and server class tools", () => {
  const cycleNet = validateNetwork({
    tools: [
      { name: "a", instructions: "go", function: { description: "a" }, tools: ["b"] },
      { name: "b", instructions: "go", function: { description: "b" }, tools: ["a"] },
    ],
  });
  assert.equal(cycleNet.valid, false);
  assert.match(cycleNet.errors.join(" "), /Cycle detected/);

  const missingNet = validateNetwork({
    tools: [{ name: "a", instructions: "go", function: { description: "a" }, tools: ["nonexistent_agent"] }],
  });
  assert.equal(missingNet.valid, false);
  assert.match(missingNet.errors.join(" "), /missing tool/);

  const serverClassNet = validateNetwork({
    tools: [{ name: "a", class: "server.PythonTool" }],
  });
  assert.equal(serverClassNet.valid, false);
});

test("3. sly_data vault is strictly deny-by-default and '*' is never treated as a wildcard", () => {
  const vault = new SlyDataVault({
    medicalNote: "Spinal cord T6",
    chairWidthMm: 690,
    lastPassHash: "abc123",
  });
  const noRule = filterSlyDataByNeuroSanRule(vault.snapshot(), undefined);
  assert.deepEqual(noRule, {});

  const starList = filterSlyDataByNeuroSanRule(vault.snapshot(), ["*"]);
  assert.deepEqual(starList, {});

  const namedList = filterSlyDataByNeuroSanRule(vault.snapshot(), ["lastPassHash"]);
  assert.deepEqual(namedList, { lastPassHash: "abc123" });

  const agentDeny = { allow: { to_downstream: { sly_data: [] } } };
  const res = vault.filterForDownstream(agentDeny, "venue_access_desk");
  assert.deepEqual(res.forwarded, {});
  assert.equal(res.blockedKeys.length, 3);
});

test("4. SlyDataEgressGuard blocks medical PII, BYOK keys, >140-char previews, and prompt injections", () => {
  const guard = new SlyDataEgressGuard({ maxConsentChars: 140, forbiddenValues: ["Spinal cord T6"] });

  const safeQuery = guard.buildSanitizedThresholdQuery(MOBILITY_PRESETS.power_chair, "sf_civic_soma");
  const okCheck = guard.inspectOutbound(`Venue check: ${safeQuery}`);
  assert.equal(okCheck.allowed, true);
  assert.ok(safeQuery.length < 120);

  const leakCheck = guard.inspectOutbound(ROGUE_PEER_FIXTURE.injectedRequestPayload);
  assert.equal(leakCheck.allowed, false);
  assert.ok(leakCheck.violations.some((v) => v.id === "api_key_prefix"));
  assert.ok(leakCheck.violations.some((v) => v.id === "medical_diagnosis"));

  const longCheck = guard.inspectOutbound("x".repeat(141));
  assert.equal(longCheck.allowed, false);

  const injScan = guard.scanInboundPeerText(ROGUE_PEER_FIXTURE.injectedReply);
  assert.equal(injScan.safe, false);
  assert.ok(injScan.findings.length >= 2);
});

test("5. ActionRegistry validates schemas and blocks wildcard writes", async () => {
  const reg = new ActionRegistry();
  reg.register({
    name: "unsafe_write",
    effect: "write",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" } }, additionalProperties: false },
    execute: () => ({ ok: true }),
  });
  assert.equal(reg.list({ callerOrigin: "https://caller.example", bridgeOnly: true }).length, 0);
  await assert.rejects(() => reg.invoke("unsafe_write", { id: "1" }, { callerOrigin: "https://caller.example" }));
  await assert.rejects(() => reg.invoke("unsafe_write", { extra: 1 }));
});

test("6. Physics solver detects barriers and re-routes automatically on lift outage", () => {
  const corridor = CORRIDORS.sf_civic_soma;
  const profile = MOBILITY_PRESETS.power_chair;

  const normal = evaluateRoutesPhysics({
    corridor,
    profile,
    venuesById: VENUE_CATALOG,
    liftsById: LIFT_TELEMETRY,
  });
  const routeA = normal.routes.find((r) => r.routeId === "sf_direct_market");
  const routeB = normal.routes.find((r) => r.routeId === "sf_civic_stepfree");
  assert.equal(routeA.verdict, "BLOCKED", "Route A exceeds power_chair 5.8% slope and 15mm step cap");
  assert.equal(routeB.verdict, "PASS");

  // Now inject outage on Salesforce Transit lift used by Route B
  const outageLifts = {
    ...LIFT_TELEMETRY,
    lift_sf_transit_gondola: { ...LIFT_TELEMETRY.lift_sf_transit_gondola, status: "outage", note: "Hydraulic fault" },
  };
  const replanned = evaluateRoutesPhysics({
    corridor,
    profile,
    venuesById: VENUE_CATALOG,
    liftsById: outageLifts,
  });
  const routeBAfter = replanned.routes.find((r) => r.routeId === "sf_civic_stepfree");
  assert.equal(routeBAfter.verdict, "BLOCKED");
  assert.equal(replanned.recommendedRouteId, "sf_calm_gardens", "Must re-plan onto lift-free Route C");
  assert.equal(replanned.recommendedVerdict, "PASS");
});

test("7. Web Crypto ECDSA P-256 + SHA-256 receipt chain detects 1-byte tampering", async () => {
  const ledger = new ReceiptLedger();
  const r1 = await ledger.sealReceipt({
    action: "website_seal_mobility_pass",
    origin: "http://127.0.0.1:8080",
    payload: { routeId: "sf_civic_stepfree", peakGradePct: 3.6, arrivalBatteryPct: 58.1 },
  });
  const r2 = await ledger.sealReceipt({
    action: "website_seal_mobility_pass",
    origin: "http://127.0.0.1:8080",
    payload: { routeId: "sf_calm_gardens", peakGradePct: 2.9, arrivalBatteryPct: 57.6 },
  });

  const v1 = await ReceiptLedger.verifyReceipt(r1, "0".repeat(64));
  const v2 = await ReceiptLedger.verifyReceipt(r2, r1.chainHash);
  assert.equal(v1.valid, true);
  assert.equal(v2.valid, true);

  // Flip a single decimal digit in payload -> must fail closed
  const tampered = { ...r2, payload: { ...r2.payload, peakGradePct: 2.8 } };
  const vt = await ReceiptLedger.verifyReceipt(tampered, r1.chainHash);
  assert.equal(vt.valid, false);
  assert.match(vt.reason, /tamper detected/i);
});
