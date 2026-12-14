// Self-contained Civic Venue Accessibility Desk read-only actions (callerOrigins: ["*"]).
// Implements the same contract as @open-agentic/curbclear-access-bridge with zero external path dependencies.

const VENUES = [
  { venueId: "sf_ferry_hall", corridorId: "sf_civic_soma", name: "Ferry Building Marketplace", clearDoorWidthMm: 1220, entryRampGradePct: 2.4, entryStepMm: 0, restroomTurnDiameterMm: 1650, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: false, ambientNoiseDb: 68, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-11-28", sourceCitation: "Port of San Francisco ADA Access Survey 2026-Q4" },
  { venueId: "sf_salesforce_park", corridorId: "sf_civic_soma", name: "Salesforce Transit Park Deck", clearDoorWidthMm: 1180, entryRampGradePct: 2.1, entryStepMm: 0, restroomTurnDiameterMm: 1680, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 56, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-03", sourceCitation: "TJPA Public Accessibility Compliance Log #SF-412" },
  { venueId: "sf_yerba_gardens", corridorId: "sf_civic_soma", name: "Yerba Buena Gardens Esplanade", clearDoorWidthMm: 1400, entryRampGradePct: 2.0, entryStepMm: 0, restroomTurnDiameterMm: 1600, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 55, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-01", sourceCitation: "YBG Conservancy Access Audit 2026-12" },
  { venueId: "sf_sfmoma_main", corridorId: "sf_civic_soma", name: "SFMOMA Howard Street Entry", clearDoorWidthMm: 1140, entryRampGradePct: 2.5, entryStepMm: 0, restroomTurnDiameterMm: 1700, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 54, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-08", sourceCitation: "SFMOMA Visitor Accessibility Spec Sheet v2026.4" },
  { venueId: "kr_gwang_plaza", corridorId: "seoul_gwanghwamun", name: "Gwanghwamun Square West Deck", clearDoorWidthMm: 1500, entryRampGradePct: 2.0, entryStepMm: 0, restroomTurnDiameterMm: 1600, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: false, ambientNoiseDb: 63, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-11-30", sourceCitation: "Seoul Metropolitan Barrier-Free Inspection #BF-2026-88" },
  { venueId: "kr_history_museum", corridorId: "seoul_gwanghwamun", name: "National Museum of Korean Contemporary History", clearDoorWidthMm: 1200, entryRampGradePct: 2.2, entryStepMm: 0, restroomTurnDiameterMm: 1680, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 53, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-06", sourceCitation: "Korea Disabled People's Development Institute BF Grade-1 Cert" },
  { venueId: "kr_sejong_hall", corridorId: "seoul_gwanghwamun", name: "Sejong Center Grand Theater Lobby", clearDoorWidthMm: 1080, entryRampGradePct: 2.8, entryStepMm: 0, restroomTurnDiameterMm: 1620, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 58, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-02", sourceCitation: "Sejong Center Facility Accessibility Record 2026" },
  { venueId: "kr_cheonggye_ramp", corridorId: "seoul_gwanghwamun", name: "Sae-munan Accessible Park Deck", clearDoorWidthMm: 1350, entryRampGradePct: 2.1, entryStepMm: 0, restroomTurnDiameterMm: 1580, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 54, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-04", sourceCitation: "Jongno-gu Universal Design Field Check #JD-19" },
  { venueId: "kr_cheonggye_plaza", corridorId: "seoul_gwanghwamun", name: "Cheonggye Plaza West Terrace", clearDoorWidthMm: 1450, entryRampGradePct: 2.4, entryStepMm: 0, restroomTurnDiameterMm: 1600, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: false, ambientNoiseDb: 60, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-05", sourceCitation: "Seoul Facilities Corp BF Audit 2026-Q4" },
  { venueId: "uk_waterloo_conc", corridorId: "london_southbank", name: "Waterloo Station Exit 6 Step-Free Concourse", clearDoorWidthMm: 1300, entryRampGradePct: 2.6, entryStepMm: 0, restroomTurnDiameterMm: 1640, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: false, ambientNoiseDb: 67, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-01", sourceCitation: "Network Rail Changing Places & Access Registry #NR-WLO" },
  { venueId: "uk_rfh_main", corridorId: "london_southbank", name: "Royal Festival Hall Riverside Foyer", clearDoorWidthMm: 1260, entryRampGradePct: 2.1, entryStepMm: 0, restroomTurnDiameterMm: 1720, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 56, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-07", sourceCitation: "Southbank Centre Access Guide BS 8300 Audit 2026" },
  { venueId: "uk_oxo_wharf", corridorId: "london_southbank", name: "Oxo Tower Wharf Ground Promenade", clearDoorWidthMm: 1120, entryRampGradePct: 1.9, entryStepMm: 0, restroomTurnDiameterMm: 1560, hasAdultChangingTable: false, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 55, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-11-29", sourceCitation: "Coin Street Accessibility Verification 2026-11" },
  { venueId: "uk_tate_modern", corridorId: "london_southbank", name: "Tate Modern Turbine Hall Ramp Entry", clearDoorWidthMm: 1600, entryRampGradePct: 2.2, entryStepMm: 0, restroomTurnDiameterMm: 1750, hasAdultChangingTable: true, hasBabyChanging: true, hasQuietRoom: true, ambientNoiseDb: 57, brailleSignage: true, automaticDoor: true, verifiedDate: "2026-12-09", sourceCitation: "Tate Modern Access & Sensory Map Audit 2026-Q4" },
];

export function registerActions(registry) {
  registry.register({
    name: "query_venue_measurements",
    description: "Returns audited venue physical measurements filtered by anonymous thresholds.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        corridorId: { type: "string" },
        minDoorWidthMm: { type: "number", minimum: 0, maximum: 3000 },
        maxGradePct: { type: "number", minimum: 0, maximum: 30 },
        maxSensoryDb: { type: "number", minimum: 30, maximum: 120 },
        needsQuietZone: { type: "boolean" },
        needsStepFreeRestroom: { type: "boolean" },
      },
    },
    execute: (args = {}) => {
      const minDoorMm = Number(args.minDoorWidthMm ?? 0);
      const maxGradePct = Number(args.maxGradePct ?? 100);
      const maxDb = Number(args.maxSensoryDb ?? 120);
      const needsQuiet = Boolean(args.needsQuietZone);
      const needsStepFreeWc = Boolean(args.needsStepFreeRestroom);
      const corridorId = args.corridorId ? String(args.corridorId) : null;

      const results = [];
      for (const v of VENUES) {
        if (corridorId && v.corridorId !== corridorId) continue;
        const checks = {
          doorClear: v.clearDoorWidthMm >= minDoorMm,
          rampClear: v.entryRampGradePct <= maxGradePct,
          noiseClear: v.ambientNoiseDb <= maxDb,
          quietClear: !needsQuiet || Boolean(v.hasQuietRoom),
          restroomClear: !needsStepFreeWc || v.restroomTurnDiameterMm >= 1525,
        };
        results.push({
          venueId: v.venueId,
          name: v.name,
          pass: Object.values(checks).every(Boolean),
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
        siteName: "Civic Venue Accessibility Desk",
        totalChecked: results.length,
        passedCount: results.filter((r) => r.pass).length,
        venues: results,
      };
    },
  });

  registry.register({
    name: "get_venue_spec",
    description: "Returns audited measurements for a single venue ID.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["venueId"],
      properties: { venueId: { type: "string" } },
    },
    execute: ({ venueId }) => {
      const venue = VENUES.find((v) => v.venueId === venueId);
      if (!venue) return { ok: false, reason: `Venue "${venueId}" not found.` };
      return { ok: true, venue };
    },
  });
}
