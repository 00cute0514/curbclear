// Self-contained Metro Lift & Curb Telemetry Desk read-only actions (callerOrigins: ["*"]).

const LIFTS = [
  { liftId: "lift_sf_montgomery", corridorId: "sf_civic_soma", stationName: "Montgomery St BART Street Lift", status: "degraded", cabWidthMm: 1090, cabDepthMm: 1380, doorWidthMm: 910, lastHeartbeat: "2026-12-14T12:40:00Z", note: "Intermittent door sensor reset; 4-minute wait reported" },
  { liftId: "lift_sf_transit_gondola", corridorId: "sf_civic_soma", stationName: "Salesforce Transit Park East Lift", status: "operational", cabWidthMm: 1420, cabDepthMm: 1650, doorWidthMm: 1070, lastHeartbeat: "2026-12-14T13:15:00Z", note: "Dual-redundant hydraulic lift bank operating normally" },
  { liftId: "lift_kr_gwang_exit2", corridorId: "seoul_gwanghwamun", stationName: "Gwanghwamun Station Exit 2 Street Lift", status: "degraded", cabWidthMm: 1040, cabDepthMm: 1350, doorWidthMm: 880, lastHeartbeat: "2026-12-14T12:30:00Z", note: "Scheduled inspection window 14:00-15:00 KST" },
  { liftId: "lift_kr_museum_deck", corridorId: "seoul_gwanghwamun", stationName: "Contemporary History Museum Plaza Lift", status: "operational", cabWidthMm: 1480, cabDepthMm: 1700, doorWidthMm: 1100, lastHeartbeat: "2026-12-14T13:18:00Z", note: "BF Grade-1 wide through-cab lift operational" },
  { liftId: "lift_uk_hungerford", corridorId: "london_southbank", stationName: "Hungerford Bridge South Lift", status: "degraded", cabWidthMm: 1050, cabDepthMm: 1360, doorWidthMm: 900, lastHeartbeat: "2026-12-14T12:22:00Z", note: "Reduced cab speed under routine maintenance" },
  { liftId: "lift_uk_rfh_river", corridorId: "london_southbank", stationName: "Royal Festival Hall Riverside Lift", status: "operational", cabWidthMm: 1500, cabDepthMm: 1720, doorWidthMm: 1120, lastHeartbeat: "2026-12-14T13:20:00Z", note: "Step-free river terrace access lift operational" },
];

export function registerActions(registry) {
  registry.register({
    name: "get_lift_status",
    description: "Returns live elevator operational status, cab door widths, and outage alerts for a corridor.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        corridorId: { type: "string" },
        simulatedOutageIds: { type: "array", items: { type: "string" } },
      },
    },
    execute: ({ corridorId = null, simulatedOutageIds = [] } = {}) => {
      const outageSet = new Set(Array.isArray(simulatedOutageIds) ? simulatedOutageIds : []);
      const lifts = LIFTS.filter((l) => !corridorId || l.corridorId === corridorId).map((l) => {
        if (outageSet.has(l.liftId)) {
          return {
            ...l,
            status: "outage",
            note: "LIVE OUTAGE ALERT: Hydraulic fault — maintenance crew dispatched (ETA 75 min).",
          };
        }
        return { ...l };
      });
      return {
        siteName: "Metro Lift & Curb Telemetry Desk",
        checkedAt: new Date().toISOString(),
        lifts,
      };
    },
  });
}
