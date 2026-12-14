// Public read-only actions shared by CurbClear with any calling Open Agentic Website (callerOrigins: ["*"]).
// Visitor private sly_data is NEVER exposed through the bridge.

import { CORRIDORS, ACCESS_STANDARDS, MOBILITY_PRESETS } from "../data/corridors.js";
import { VENUE_CATALOG, LIFT_TELEMETRY } from "../data/peer-catalogs.js";
import { evaluateRoutesPhysics } from "../runtime/physics-worker.js";

export function registerActions(registry) {
  // Parity with agent-manifest.json actions.agentTools read-only actions so external nsdeploy callers can execute CurbClear directly
  registry.register({
    name: "get_corridor_state",
    description: "Reads public urban corridor geometry, candidate step-free routes, and ADA/ISO/BF standards (read-only public data).",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        corridorId: { type: "string", enum: Object.keys(CORRIDORS) },
      },
    },
    execute: ({ corridorId = "sf_civic_soma" } = {}) => {
      const corridor = CORRIDORS[corridorId];
      if (!corridor) return { ok: false, reason: `Unknown corridor "${corridorId}".` };
      return {
        ok: true,
        corridor,
        standards: ACCESS_STANDARDS,
        liftOutages: [],
        availableCorridors: Object.values(CORRIDORS).map((c) => ({ id: c.id, name: c.name, city: c.city })),
      };
    },
  });

  registry.register({
    name: "get_mobility_presets",
    description: "Lists anonymous reference mobility profile thresholds without any personal or medical fields.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
    execute: () => ({
      ok: true,
      presets: Object.values(MOBILITY_PRESETS).map((p) => ({
        id: p.id,
        label: p.label,
        chairWidthMm: p.chairWidthMm,
        minDoorWidthMm: p.minDoorWidthMm,
        maxGradePct: p.maxGradePct,
        maxStepMm: p.maxStepMm,
        maxSensoryDb: p.maxSensoryDb,
      })),
    }),
  });

  registry.register({
    name: "list_corridors",
    description: "Lists all audited urban accessibility corridors and their ADA/ISO/BF standards.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
    execute: () => ({
      corridors: Object.values(CORRIDORS).map((c) => ({
        id: c.id,
        name: c.name,
        city: c.city,
        originLabel: c.originLabel,
        destinationLabel: c.destinationLabel,
        standardRef: c.standardRef,
        routeCount: c.routes.length,
      })),
      standards: ACCESS_STANDARDS,
    }),
  });

  registry.register({
    name: "evaluate_accessibility_constraints",
    description:
      "Evaluates candidate step-free routes in a corridor against anonymous physical constraints (door width mm, max slope %, max step mm, noise dB). Never accepts personal or medical fields.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["corridorId"],
      properties: {
        corridorId: { type: "string", enum: Object.keys(CORRIDORS) },
        minDoorWidthMm: { type: "number", minimum: 500, maximum: 2000 },
        maxGradePct: { type: "number", minimum: 1, maximum: 20 },
        maxStepMm: { type: "number", minimum: 0, maximum: 100 },
        maxSensoryDb: { type: "number", minimum: 40, maximum: 110 },
      },
    },
    execute: ({ corridorId, minDoorWidthMm = 780, maxGradePct = 5.5, maxStepMm = 15, maxSensoryDb = 74 }) => {
      const corridor = CORRIDORS[corridorId];
      const baseProfile = {
        ...MOBILITY_PRESETS.power_chair,
        privateFields: {},
        minDoorWidthMm,
        maxGradePct,
        maxStepMm,
        maxSensoryDb,
      };
      return evaluateRoutesPhysics({
        corridor,
        profile: baseProfile,
        venuesById: VENUE_CATALOG,
        liftsById: LIFT_TELEMETRY,
      });
    },
  });

  registry.register({
    name: "get_curbclear_capabilities",
    description: "Returns CurbClear OAW MVP 0.3 conformance metadata and supported public read-only bridge actions.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
    execute: () => ({
      protocol: "open-agentic-web/mvp-0.3",
      bridgeProtocol: "nsdeploy-actions-v1",
      network: "curbclear_navigator",
      slyDataPolicy: "deny-by-default",
      publicReadActions: ["list_corridors", "evaluate_accessibility_constraints", "get_curbclear_capabilities"],
    }),
  });
}
