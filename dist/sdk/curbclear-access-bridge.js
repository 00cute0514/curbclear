// @open-agentic/curbclear-access-bridge (MIT License, Team NoA)
// Reusable helper that lets any civic venue, museum, cafe, or transit site publish
// verified physical accessibility measurements over an OAW MVP 0.3 Action Bridge.

export function createVenueAccessBridge({
  siteName,
  venues = [],
  callerOrigins = ["*"],
} = {}) {
  const venueMap = new Map(venues.map((v) => [v.venueId, v]));

  function filterByConstraints(args = {}) {
    const minDoorMm = Number(args.minDoorWidthMm ?? 0);
    const maxGradePct = Number(args.maxGradePct ?? 100);
    const maxDb = Number(args.maxSensoryDb ?? 120);
    const needsQuiet = Boolean(args.needsQuietZone);
    const needsStepFreeWc = Boolean(args.needsStepFreeRestroom);
    const corridorId = args.corridorId ? String(args.corridorId) : null;

    const results = [];
    for (const v of venues) {
      if (corridorId && v.corridorId !== corridorId) continue;
      const checks = {
        doorClear: v.clearDoorWidthMm >= minDoorMm,
        rampClear: v.entryRampGradePct <= maxGradePct,
        noiseClear: v.ambientNoiseDb <= maxDb,
        quietClear: !needsQuiet || Boolean(v.hasQuietRoom),
        restroomClear: !needsStepFreeWc || v.restroomTurnDiameterMm >= 1525,
      };
      const pass = Object.values(checks).every(Boolean);
      results.push({
        venueId: v.venueId,
        name: v.name,
        pass,
        checks,
        measurements: {
          clearDoorWidthMm: v.clearDoorWidthMm,
          entryRampGradePct: v.entryRampGradePct,
          entryStepMm: v.entryStepMm,
          restroomTurnDiameterMm: v.restroomTurnDiameterMm,
          ambientNoiseDb: v.ambientNoiseDb,
          hasQuietRoom: v.hasQuietRoom,
          hasBabyChanging: v.hasBabyChanging,
          hasAdultChangingTable: v.hasAdultChangingTable,
          automaticDoor: v.automaticDoor,
        },
        verifiedDate: v.verifiedDate,
        sourceCitation: v.sourceCitation,
      });
    }
    return {
      siteName: siteName || "Venue Accessibility Desk",
      totalChecked: results.length,
      passedCount: results.filter((r) => r.pass).length,
      venues: results,
    };
  }

  return function registerActions(registry) {
    registry.register({
      name: "query_venue_measurements",
      description:
        "Checks physical venue measurements (door width mm, entry ramp grade %, turning circle mm, noise dB) against anonymous physical thresholds. Never accepts medical or identity fields.",
      effect: "read",
      availability: "bridge",
      callerOrigins,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          corridorId: { type: "string", description: "Optional corridor id filter." },
          minDoorWidthMm: { type: "number", minimum: 0, maximum: 3000 },
          maxGradePct: { type: "number", minimum: 0, maximum: 30 },
          maxSensoryDb: { type: "number", minimum: 30, maximum: 120 },
          needsQuietZone: { type: "boolean" },
          needsStepFreeRestroom: { type: "boolean" },
        },
      },
      execute: (args) => filterByConstraints(args),
    });

    registry.register({
      name: "get_venue_spec",
      description: "Returns verified physical measurements and audit citation for one venue ID.",
      effect: "read",
      availability: "bridge",
      callerOrigins,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["venueId"],
        properties: {
          venueId: { type: "string" },
        },
      },
      execute: ({ venueId }) => {
        const venue = venueMap.get(venueId);
        if (!venue) {
          return { ok: false, reason: `Venue "${venueId}" not found in published catalog.` };
        }
        return { ok: true, venue };
      },
    });
  };
}
