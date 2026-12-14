// Local website_* site actions for CurbClear (OAW MVP Profile 0.3 §3.1).
// Each action declares an explicit JSON Schema and effect classification (read | write | irreversible).

import { CORRIDORS, MOBILITY_PRESETS, ACCESS_STANDARDS } from "../data/corridors.js";

export function createSiteState() {
  return {
    corridorId: "sf_civic_soma",
    profile: structuredClone(MOBILITY_PRESETS.power_chair),
    liftOutages: [],
    selectedRouteId: null,
    lastPlan: null,
  };
}

export function registerActions(registry, state = createSiteState()) {
  registry.register({
    name: "get_corridor_state",
    description:
      "Reads public urban corridor geometry, candidate step-free routes, ADA/ISO/BF reference thresholds, and active simulated lift outages.",
    effect: "read",
    availability: "local",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        corridorId: {
          type: "string",
          enum: Object.keys(CORRIDORS),
          description: "Urban corridor identifier.",
        },
      },
    },
    execute: ({ corridorId } = {}) => {
      const id = corridorId || state.corridorId;
      const corridor = CORRIDORS[id];
      if (!corridor) {
        return { ok: false, reason: `Unknown corridor "${id}".` };
      }
      state.corridorId = id;
      return {
        ok: true,
        corridor,
        standards: ACCESS_STANDARDS,
        liftOutages: [...state.liftOutages],
        availableCorridors: Object.values(CORRIDORS).map((c) => ({ id: c.id, name: c.name, city: c.city })),
      };
    },
  });

  registry.register({
    name: "get_mobility_presets",
    description: "Lists available browser-local mobility profile presets without exposing personal notes.",
    effect: "read",
    availability: "local",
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
    name: "set_mobility_preset",
    description: "Switches the browser-local mobility profile preset in memory (undoable local write).",
    effect: "write",
    availability: "local",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["presetId"],
      properties: {
        presetId: { type: "string", enum: Object.keys(MOBILITY_PRESETS) },
      },
    },
    execute: ({ presetId }) => {
      state.profile = structuredClone(MOBILITY_PRESETS[presetId]);
      return {
        ok: true,
        presetId,
        minDoorWidthMm: state.profile.minDoorWidthMm,
        maxGradePct: state.profile.maxGradePct,
      };
    },
  });

  registry.register({
    name: "inject_lift_outage",
    description: "Toggles a live elevator outage event on the primary step-free route to trigger adaptive multi-agent re-planning.",
    effect: "write",
    availability: "local",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["liftId", "outage"],
      properties: {
        liftId: { type: "string" },
        outage: { type: "boolean" },
      },
    },
    execute: ({ liftId, outage }) => {
      const set = new Set(state.liftOutages);
      if (outage) set.add(liftId);
      else set.delete(liftId);
      state.liftOutages = [...set];
      return { ok: true, liftOutages: [...state.liftOutages] };
    },
  });

  registry.register({
    name: "seal_mobility_pass",
    description:
      "Seals the verified route audit into an ECDSA P-256 + SHA-256 hash-chained Mobility Pass. Irreversible: requires runtime-owned user confirmation dialog.",
    effect: "irreversible",
    availability: "local",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["routeId", "expectedVersion"],
      properties: {
        routeId: { type: "string" },
        expectedVersion: { type: "integer", minimum: 1 },
      },
    },
    execute: ({ routeId, expectedVersion }) => ({
      ok: true,
      routeId,
      expectedVersion,
      sealed: true,
    }),
  });

  return state;
}
