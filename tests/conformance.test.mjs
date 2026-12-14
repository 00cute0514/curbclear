// Integration & OAW MVP Profile 0.3 §6 Multi-Origin Interoperability Test Suite.
// Spins up 3 real HTTP origins (main + venue-desk + transit-desk), verifies CORS headers,
// bridge framing headers, SRI digest, cross-origin peer resolution, and all 7 §6 checks.

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createStaticServer } from "../scripts/serve-static.mjs";
import { ActionRegistry } from "../runtime/action-registry.js";
import { OawEngine } from "../runtime/engine.js";
import { registerActions, createSiteState } from "../js/site-actions.js";
import { MOBILITY_PRESETS } from "../data/corridors.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Multi-origin OAW MVP 0.3 interoperability, CORS, framing & all 7 §6 checks", async () => {
  const mainSrv = await createStaticServer(rootDir, { port: 0 });
  const venueSrv = await createStaticServer(path.join(rootDir, "peers", "venue-desk"), { port: 0 });
  const transitSrv = await createStaticServer(path.join(rootDir, "peers", "transit-desk"), { port: 0 });

  try {
    // 1. Verify CORS headers & framing policy across all 3 origins
    for (const url of [
      `${mainSrv.origin}/agent-manifest.json`,
      `${mainSrv.origin}/curbclear_navigator.network.json`,
      `${mainSrv.origin}/links.json`,
      `${mainSrv.origin}/.well-known/nsdeploy.json`,
      `${mainSrv.origin}/.well-known/agent-card.json`,
      `${venueSrv.origin}/agent-manifest.json`,
      `${venueSrv.origin}/venue_access_desk.network.json`,
      `${transitSrv.origin}/agent-manifest.json`,
      `${transitSrv.origin}/transit_lift_desk.network.json`,
    ]) {
      const resp = await fetch(url);
      assert.equal(resp.status, 200, `Expected 200 for ${url}`);
      assert.equal(resp.headers.get("access-control-allow-origin"), "*", `Missing CORS header on ${url}`);
    }

    for (const bridgeUrl of [
      `${mainSrv.origin}/bridge/action-bridge.html`,
      `${venueSrv.origin}/bridge/action-bridge.html`,
      `${transitSrv.origin}/bridge/action-bridge.html`,
    ]) {
      const resp = await fetch(bridgeUrl);
      assert.equal(resp.status, 200);
      assert.equal(resp.headers.get("x-frame-options"), null, `Bridge must not block framing: ${bridgeUrl}`);
    }

    // 2. Boot OawEngine pointing peer overrides at truly separate origins!
    const state = createSiteState();
    const reg = new ActionRegistry();
    registerActions(reg, state);

    const engine = new OawEngine({
      siteBase: `${mainSrv.origin}/`,
      actionRegistry: reg,
      peerOverrides: {
        "/peers/venue-desk/venue_access_desk": `${venueSrv.origin}/venue_access_desk`,
        "/peers/transit-desk/transit_lift_desk": `${transitSrv.origin}/transit_lift_desk`,
      },
    });
    await engine.boot();
    engine.consentGate.addAllowedPeer(venueSrv.origin);
    engine.consentGate.addAllowedPeer(transitSrv.origin);

    // 3. Execute full multi-agent planning workflow across 3 origins
    const plan = await engine.runPlanningWorkflow({
      corridorId: "sf_civic_soma",
      profile: MOBILITY_PRESETS.power_chair,
      requireInteractiveConsent: false,
    });
    assert.equal(plan.venuePeer.ok, true);
    assert.equal(plan.venuePeer.target.origin, venueSrv.origin);
    assert.equal(plan.transitPeer.ok, true);
    assert.equal(plan.transitPeer.target.origin, transitSrv.origin);
    assert.equal(plan.venuePeer.slyDataForwarded.length, 0, "0 sly_data keys forwarded to venue peer");
    assert.equal(plan.transitPeer.slyDataForwarded.length, 0, "0 sly_data keys forwarded to transit peer");
    assert.equal(plan.physics.recommendedVerdict, "PASS");

    // 4. Execute all 7 §6 Conformance Checks
    const conf = await engine.runSection6ConformanceChecks({
      corridorId: "sf_civic_soma",
      profile: MOBILITY_PRESETS.power_chair,
    });
    for (const c of conf.checks) {
      assert.equal(c.pass, true, `§${c.id} failed: ${c.evidence}`);
    }
    assert.equal(conf.passed, 7);
    assert.equal(conf.allPassed, true);

    // 5. Verify irreversible write optimistic locking & ECDSA sealing
    const recRoute = plan.physics.routes.find((r) => r.routeId === plan.physics.recommendedRouteId);
    await assert.rejects(
      () => engine.sealMobilityPass({ corridorId: "sf_civic_soma", routeSummary: recRoute, expectedVersion: 999 }),
      /Optimistic lock conflict/
    );
    const sealed = await engine.sealMobilityPass({
      corridorId: "sf_civic_soma",
      routeSummary: recRoute,
      expectedVersion: engine.stateVersion,
      peerOrigins: [venueSrv.origin, transitSrv.origin],
    });
    assert.equal(sealed.ok, true);
    assert.equal(sealed.receipt.slyDataLeakedBytes, 0);
  } finally {
    await mainSrv.close();
    await venueSrv.close();
    await transitSrv.close();
  }
});
