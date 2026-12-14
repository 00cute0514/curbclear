// Grounded urban accessibility corridor datasets and mobility profile presets.
// Physical reference thresholds cite ADA 2010 Standards (§403, §404, §405),
// ISO 21542:2021, and Korea Barrier-Free (BF) pedestrian design guidelines.

export const ACCESS_STANDARDS = Object.freeze({
  adaMaxRampGradePct: 8.33,       // 1:12 slope per ADA 2010 §405.2
  adaPreferredGradePct: 5.0,      // 1:20 walking surface per ADA 2010 §403.3
  adaMinDoorWidthMm: 815,         // 32 in clear opening per ADA 2010 §404.2.3
  adaTurnCircleMm: 1525,          // 60 in turning space per ADA 2010 §304.3.1
  isoMaxVerticalStepMm: 13,       // 13 mm bevelled max per ADA §303.3 / ISO 21542
  koreanBfMinDoorMm: 900,         // Korea BF recommended clear door width
  quietThresholdDb: 65,           // Acoustic comfort reference ceiling
});

export const MOBILITY_PRESETS = Object.freeze({
  power_chair: {
    id: "power_chair",
    label: "Power Chair (Wide)",
    shortLabel: "Power Chair",
    description: "Mid-wheel motorized chair, wide footprint, strict curb and battery reserve margin.",
    privateFields: {
      deviceLabel: "Group-3 Power Wheelchair (690mm frame)",
      medicalNote: "Spinal cord T6 - avoid jarring curb impacts and steep uncontrolled descents",
      emergencyContact: "Stored locally only - never transmitted",
    },
    chairWidthMm: 690,
    minDoorWidthMm: 780,
    maxGradePct: 5.8,
    maxStepMm: 15,
    totalMassKg: 185,          // user + power chair mass for ramp energy physics
    batteryCapacityWh: 420,
    batterySocPct: 62,
    minBatteryReservePct: 22,
    maxSensoryDb: 74,
    needsStepFreeRestroom: true,
    needsQuietZone: false,
    speedMps: 1.25,
  },
  manual_chair: {
    id: "manual_chair",
    label: "Manual Wheelchair",
    shortLabel: "Manual Chair",
    description: "Self-propelled rigid chair prioritizing low sustained slope under 4.8% ADA comfort bound.",
    privateFields: {
      deviceLabel: "Ultralight Rigid Manual Chair (610mm frame)",
      medicalNote: "Shoulder preservation - limit grades above 4.8% and high-friction cobbles",
      emergencyContact: "Stored locally only - never transmitted",
    },
    chairWidthMm: 610,
    minDoorWidthMm: 740,
    maxGradePct: 4.8,
    maxStepMm: 12,
    totalMassKg: 88,
    batteryCapacityWh: 180,     // metabolic effort equivalent budget (Wh-eq)
    batterySocPct: 78,
    minBatteryReservePct: 30,
    maxSensoryDb: 76,
    needsStepFreeRestroom: true,
    needsQuietZone: false,
    speedMps: 1.05,
  },
  double_stroller: {
    id: "double_stroller",
    label: "Double Stroller",
    shortLabel: "Stroller",
    description: "Side-by-side twin stroller needing wide doorways, lifts, and changing facilities.",
    privateFields: {
      deviceLabel: "Side-by-Side Double Stroller (750mm)",
      medicalNote: "Two infants - require elevator redundancy and nursing/changing access",
      emergencyContact: "Stored locally only - never transmitted",
    },
    chairWidthMm: 750,
    minDoorWidthMm: 840,
    maxGradePct: 7.2,
    maxStepMm: 25,
    totalMassKg: 42,
    batteryCapacityWh: 260,
    batterySocPct: 85,
    minBatteryReservePct: 25,
    maxSensoryDb: 75,
    needsStepFreeRestroom: true,
    needsQuietZone: false,
    speedMps: 1.15,
  },
  sensory_calm: {
    id: "sensory_calm",
    label: "Sensory-Calm Walker",
    shortLabel: "Sensory Calm",
    description: "Ambulatory visitor requiring low acoustic load (<=64 dB) and verified quiet rooms.",
    privateFields: {
      deviceLabel: "Noise-cancelling sensory profile",
      medicalNote: "Autism sensory overload risk above 65 dB - avoid construction and sirens",
      emergencyContact: "Stored locally only - never transmitted",
    },
    chairWidthMm: 500,
    minDoorWidthMm: 700,
    maxGradePct: 8.5,
    maxStepMm: 45,
    totalMassKg: 72,
    batteryCapacityWh: 300,
    batterySocPct: 90,
    minBatteryReservePct: 25,
    maxSensoryDb: 64,
    needsStepFreeRestroom: false,
    needsQuietZone: true,
    speedMps: 1.2,
  },
});

export const CORRIDORS = Object.freeze({
  sf_civic_soma: {
    id: "sf_civic_soma",
    name: "San Francisco: Embarcadero to SFMOMA",
    city: "San Francisco, CA",
    originLabel: "Ferry Building Plaza",
    destinationLabel: "SFMOMA & Yerba Buena",
    distanceUnit: "m",
    standardRef: "ADA 2010 Standards (§403, §404, §405)",
    nodes: [
      { id: "sf_ferry", label: "Ferry Building", x: 78, y: 182, venueId: "sf_ferry_hall", elevM: 3.0 },
      { id: "sf_market", label: "Market & 2nd", x: 258, y: 84, venueId: null, elevM: 12.6, liftId: "lift_sf_montgomery" },
      { id: "sf_mission", label: "Salesforce Park", x: 274, y: 196, venueId: "sf_salesforce_park", elevM: 7.4, liftId: "lift_sf_transit_gondola" },
      { id: "sf_howard", label: "Howard Promenade", x: 468, y: 274, venueId: "sf_yerba_gardens", elevM: 6.2 },
      { id: "sf_third", label: "3rd St Crossing", x: 462, y: 118, venueId: null, elevM: 10.8 },
      { id: "sf_sfmoma", label: "SFMOMA Entry", x: 662, y: 168, venueId: "sf_sfmoma_main", elevM: 8.5 },
    ],
    routes: [
      {
        id: "sf_direct_market",
        name: "A. Shortest Street (Market & 2nd)",
        strategy: "shortest",
        nodeIds: ["sf_ferry", "sf_market", "sf_third", "sf_sfmoma"],
        segments: [
          { from: "sf_ferry", to: "sf_market", distM: 620, gradePct: 6.4, maxStepMm: 18, surface: "granite_brick", rollingCoeff: 0.022, noiseDb: 78, liftId: "lift_sf_montgomery", note: "Historic brick apron + bus lane noise" },
          { from: "sf_market", to: "sf_third", distM: 480, gradePct: 5.6, maxStepMm: 16, surface: "asphalt_patch", rollingCoeff: 0.018, noiseDb: 76, liftId: null, note: "Active curb utility trench plates" },
          { from: "sf_third", to: "sf_sfmoma", distM: 390, gradePct: 4.1, maxStepMm: 8, surface: "smooth_concrete", rollingCoeff: 0.013, noiseDb: 72, liftId: null, note: "Wide concrete sidewalk to Third St" },
        ],
      },
      {
        id: "sf_civic_stepfree",
        name: "B. Step-Free Civic Corridor (Salesforce Park)",
        strategy: "step_free",
        nodeIds: ["sf_ferry", "sf_mission", "sf_third", "sf_sfmoma"],
        segments: [
          { from: "sf_ferry", to: "sf_mission", distM: 690, gradePct: 3.1, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 63, liftId: "lift_sf_transit_gondola", note: "Level plaza + Salesforce Transit lift" },
          { from: "sf_mission", to: "sf_third", distM: 510, gradePct: 2.8, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 60, liftId: null, note: "Elevated garden bridge deck, tactile strips" },
          { from: "sf_third", to: "sf_sfmoma", distM: 390, gradePct: 3.6, maxStepMm: 6, surface: "smooth_concrete", rollingCoeff: 0.013, noiseDb: 62, liftId: null, note: "Flush curb ramps to SFMOMA Howard entry" },
        ],
      },
      {
        id: "sf_calm_gardens",
        name: "C. Calm Garden Bypass (No Lift Dependency)",
        strategy: "calm_redundant",
        nodeIds: ["sf_ferry", "sf_mission", "sf_howard", "sf_sfmoma"],
        segments: [
          { from: "sf_ferry", to: "sf_mission", distM: 710, gradePct: 2.9, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 61, liftId: null, note: "Ground-level Mission plaza sidewalk (lift-free)" },
          { from: "sf_mission", to: "sf_howard", distM: 640, gradePct: 2.2, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.011, noiseDb: 57, liftId: null, note: "Tree-lined Yerba Buena garden promenade" },
          { from: "sf_howard", to: "sf_sfmoma", distM: 430, gradePct: 2.6, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 58, liftId: null, note: "Howard St flush automatic glass entrance" },
        ],
      },
    ],
  },

  seoul_gwanghwamun: {
    id: "seoul_gwanghwamun",
    name: "Seoul: Gwanghwamun to Cheonggye Plaza",
    city: "Seoul, South Korea",
    originLabel: "Gwanghwamun Square",
    destinationLabel: "Sejong Center & Cheonggye",
    distanceUnit: "m",
    standardRef: "Korea BF Certification & ISO 21542:2021",
    nodes: [
      { id: "kr_gwang", label: "Gwanghwamun Sq", x: 78, y: 178, venueId: "kr_gwang_plaza", elevM: 32.0 },
      { id: "kr_underpass", label: "Line 5 Underpass", x: 266, y: 86, venueId: null, elevM: 25.0, liftId: "lift_kr_gwang_exit2" },
      { id: "kr_history", label: "History Museum", x: 280, y: 202, venueId: "kr_history_museum", elevM: 31.2, liftId: "lift_kr_museum_deck" },
      { id: "kr_sejong", label: "Sejong Center", x: 472, y: 132, venueId: "kr_sejong_hall", elevM: 30.8 },
      { id: "kr_park", label: "Sae-munan Deck", x: 476, y: 274, venueId: "kr_cheonggye_ramp", elevM: 29.8 },
      { id: "kr_cheong", label: "Cheonggye Plaza", x: 662, y: 174, venueId: "kr_cheonggye_plaza", elevM: 29.2 },
    ],
    routes: [
      {
        id: "kr_direct_underpass",
        name: "A. Shortest Underpass (Line 5 Arcade)",
        strategy: "shortest",
        nodeIds: ["kr_gwang", "kr_underpass", "kr_sejong", "kr_cheong"],
        segments: [
          { from: "kr_gwang", to: "kr_underpass", distM: 340, gradePct: 6.9, maxStepMm: 22, surface: "granite_brick", rollingCoeff: 0.021, noiseDb: 75, liftId: "lift_kr_gwang_exit2", note: "Steep granite ramp + older exit lift" },
          { from: "kr_underpass", to: "kr_sejong", distM: 410, gradePct: 5.2, maxStepMm: 14, surface: "smooth_concrete", rollingCoeff: 0.015, noiseDb: 73, liftId: null, note: "High pedestrian rush-hour congestion" },
          { from: "kr_sejong", to: "kr_cheong", distM: 450, gradePct: 3.4, maxStepMm: 8, surface: "smooth_concrete", rollingCoeff: 0.013, noiseDb: 71, liftId: null, note: "Sejong-daero arterial curb cut" },
        ],
      },
      {
        id: "kr_bf_cultural",
        name: "B. BF-Certified Cultural Walk (Museum Deck)",
        strategy: "step_free",
        nodeIds: ["kr_gwang", "kr_history", "kr_sejong", "kr_cheong"],
        segments: [
          { from: "kr_gwang", to: "kr_history", distM: 420, gradePct: 2.4, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.011, noiseDb: 61, liftId: "lift_kr_museum_deck", note: "Wide BF-certified granite flush promenade" },
          { from: "kr_history", to: "kr_sejong", distM: 460, gradePct: 2.9, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 62, liftId: null, note: "Signalized wide crosswalk with tactile audio" },
          { from: "kr_sejong", to: "kr_cheong", distM: 450, gradePct: 3.1, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 63, liftId: null, note: "Level plaza paving with rest benches" },
        ],
      },
      {
        id: "kr_calm_surface",
        name: "C. Lift-Free Calm Surface Route",
        strategy: "calm_redundant",
        nodeIds: ["kr_gwang", "kr_history", "kr_park", "kr_cheong"],
        segments: [
          { from: "kr_gwang", to: "kr_history", distM: 450, gradePct: 2.3, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.011, noiseDb: 59, liftId: null, note: "Surface square path, zero elevator dependency" },
          { from: "kr_history", to: "kr_park", distM: 520, gradePct: 2.1, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.011, noiseDb: 56, liftId: null, note: "Quiet landscaped cultural park trail" },
          { from: "kr_park", to: "kr_cheong", distM: 490, gradePct: 2.5, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 58, liftId: null, note: "Gentle 1:24 ramp into Cheonggye terrace" },
        ],
      },
    ],
  },

  london_southbank: {
    id: "london_southbank",
    name: "London: Waterloo to Tate Modern",
    city: "London, UK",
    originLabel: "Waterloo Station",
    destinationLabel: "Royal Festival Hall & Tate Modern",
    distanceUnit: "m",
    standardRef: "UK BS 8300-1:2018 & ISO 21542:2021",
    nodes: [
      { id: "uk_waterloo", label: "Waterloo Exit 6", x: 78, y: 180, venueId: "uk_waterloo_conc", elevM: 7.5 },
      { id: "uk_bridge", label: "Hungerford Ramp", x: 268, y: 84, venueId: null, elevM: 12.1, liftId: "lift_uk_hungerford" },
      { id: "uk_rfh", label: "Royal Festival Hall", x: 274, y: 198, venueId: "uk_rfh_main", elevM: 6.0, liftId: "lift_uk_rfh_river" },
      { id: "uk_oxo", label: "Oxo Riverside", x: 468, y: 274, venueId: "uk_oxo_wharf", elevM: 5.2 },
      { id: "uk_blackfriars", label: "Upper Ground", x: 466, y: 122, venueId: null, elevM: 7.4 },
      { id: "uk_tate", label: "Tate Modern", x: 662, y: 170, venueId: "uk_tate_modern", elevM: 5.8 },
    ],
    routes: [
      {
        id: "uk_direct_upper",
        name: "A. Shortest Street (Upper Ground)",
        strategy: "shortest",
        nodeIds: ["uk_waterloo", "uk_bridge", "uk_blackfriars", "uk_tate"],
        segments: [
          { from: "uk_waterloo", to: "uk_bridge", distM: 490, gradePct: 6.1, maxStepMm: 19, surface: "cobble_setts", rollingCoeff: 0.025, noiseDb: 77, liftId: "lift_uk_hungerford", note: "Cobble apron + bridge approach slope" },
          { from: "uk_bridge", to: "uk_blackfriars", distM: 610, gradePct: 4.9, maxStepMm: 14, surface: "asphalt_patch", rollingCoeff: 0.017, noiseDb: 74, liftId: null, note: "Delivery bays along Upper Ground" },
          { from: "uk_blackfriars", to: "uk_tate", distM: 480, gradePct: 3.8, maxStepMm: 8, surface: "smooth_concrete", rollingCoeff: 0.013, noiseDb: 70, liftId: null, note: "Turbine Hall west ramp access" },
        ],
      },
      {
        id: "uk_rfh_stepfree",
        name: "B. Step-Free Southbank Lift Deck",
        strategy: "step_free",
        nodeIds: ["uk_waterloo", "uk_rfh", "uk_blackfriars", "uk_tate"],
        segments: [
          { from: "uk_waterloo", to: "uk_rfh", distM: 540, gradePct: 2.9, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 63, liftId: "lift_uk_rfh_river", note: "Step-free concourse + RFH riverside lift" },
          { from: "uk_rfh", to: "uk_blackfriars", distM: 620, gradePct: 2.4, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 62, liftId: null, note: "Level Queen's Walk paving" },
          { from: "uk_blackfriars", to: "uk_tate", distM: 480, gradePct: 2.7, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 61, liftId: null, note: "Wide Turbine Hall smooth ramp" },
        ],
      },
      {
        id: "uk_calm_riverside",
        name: "C. Lift-Free Thames Quiet Promenade",
        strategy: "calm_redundant",
        nodeIds: ["uk_waterloo", "uk_rfh", "uk_oxo", "uk_tate"],
        segments: [
          { from: "uk_waterloo", to: "uk_rfh", distM: 580, gradePct: 2.6, maxStepMm: 5, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 60, liftId: null, note: "Surface Belvedere Rd step-free crossing" },
          { from: "uk_rfh", to: "uk_oxo", distM: 660, gradePct: 1.9, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.011, noiseDb: 58, liftId: null, note: "Flat riverside boardwalk, benches every 120m" },
          { from: "uk_oxo", to: "uk_tate", distM: 530, gradePct: 2.2, maxStepMm: 4, surface: "smooth_concrete", rollingCoeff: 0.012, noiseDb: 59, liftId: null, note: "Direct flat entry into Tate Modern river doors" },
        ],
      },
    ],
  },
});
