// Isolated Web Worker & Pure Physics Solver for CurbClear (MIT License, Team NoA).
// Computes deterministic ADA/ISO/BF barrier audits, ramp energy physics, battery reserve,
// and multi-objective Pareto rankings (Safety Margin vs Battery Reserve vs Travel Time vs Noise).

const GRAVITY = 9.80665;        // m/s^2
const DRIVETRAIN_EFF = 0.72;    // Electric wheelchair motor + controller efficiency
const JOULES_PER_WH = 3600;

export function evaluateRoutesPhysics({ corridor, profile, venuesById, liftsById }) {
  const results = [];
  const startBatteryWh = (profile.batteryCapacityWh * profile.batterySocPct) / 100;

  for (const route of corridor.routes) {
    let totalDistM = 0;
    let totalEnergyWh = 0;
    let peakGradePct = 0;
    let peakStepMm = 0;
    let peakNoiseDb = 0;
    let minDoorClearMm = 9999;
    let minTurnCircleMm = 9999;
    let liftFailures = [];
    let barrierFlags = [];
    let cautionFlags = [];

    const profileSamples = [{ distM: 0, gradePct: 0, batteryPct: profile.batterySocPct, label: corridor.originLabel }];
    const stopAudits = [];

    // Audit segment geometry, slope energy, curb steps, noise, and lift telemetry
    for (const seg of route.segments) {
      totalDistM += seg.distM;
      const gradeFrac = seg.gradePct / 100;
      const theta = Math.atan(gradeFrac);
      // Mechanical work against rolling resistance + climb component (uphill worst-case margin)
      const forceN = profile.totalMassKg * GRAVITY * (seg.rollingCoeff * Math.cos(theta) + Math.sin(theta));
      const segEnergyWh = Math.max(0.4, (forceN * seg.distM) / (DRIVETRAIN_EFF * JOULES_PER_WH));
      totalEnergyWh += segEnergyWh;

      peakGradePct = Math.max(peakGradePct, seg.gradePct);
      peakStepMm = Math.max(peakStepMm, seg.maxStepMm);
      peakNoiseDb = Math.max(peakNoiseDb, seg.noiseDb);

      if (seg.gradePct > profile.maxGradePct) {
        barrierFlags.push(
          `Slope ${seg.gradePct.toFixed(1)}% (${seg.from} -> ${seg.to}) exceeds local limit ${profile.maxGradePct.toFixed(1)}%.`
        );
      } else if (seg.gradePct > profile.maxGradePct * 0.85) {
        cautionFlags.push(`Segment grade ${seg.gradePct.toFixed(1)}% is near your ${profile.maxGradePct.toFixed(1)}% cap.`);
      }

      if (seg.maxStepMm > profile.maxStepMm) {
        barrierFlags.push(
          `Curb lip ${seg.maxStepMm}mm (${seg.from} -> ${seg.to}) exceeds chair max step ${profile.maxStepMm}mm.`
        );
      }

      if (seg.noiseDb > profile.maxSensoryDb) {
        const msg = `Acoustic load ${seg.noiseDb} dB exceeds ${profile.maxSensoryDb} dB sensory ceiling.`;
        if (profile.needsQuietZone) {
          barrierFlags.push(msg);
        } else {
          cautionFlags.push(msg);
        }
      }

      if (seg.liftId && liftsById && liftsById[seg.liftId]) {
        const lift = liftsById[seg.liftId];
        if (lift.status === "outage") {
          liftFailures.push(lift);
          barrierFlags.push(`Lift OUTAGE: ${lift.stationName} (${lift.note}).`);
        } else if (lift.status === "degraded") {
          cautionFlags.push(`Lift degraded: ${lift.stationName} (${lift.note}).`);
        }
        if (lift.doorWidthMm < profile.minDoorWidthMm) {
          barrierFlags.push(`Lift door ${lift.doorWidthMm}mm < required ${profile.minDoorWidthMm}mm.`);
        }
      }

      const remainingWh = Math.max(0, startBatteryWh - totalEnergyWh);
      const remainingPct = Number(((remainingWh / profile.batteryCapacityWh) * 100).toFixed(1));
      const toNode = corridor.nodes.find((n) => n.id === seg.to);
      profileSamples.push({
        distM: totalDistM,
        gradePct: seg.gradePct,
        batteryPct: remainingPct,
        label: toNode ? toNode.label : seg.to,
      });
    }

    // Audit every venue node along the route against peer-fetched physical measurements
    for (const nodeId of route.nodeIds) {
      const node = corridor.nodes.find((n) => n.id === nodeId);
      if (!node || !node.venueId) continue;
      const venue = venuesById ? venuesById[node.venueId] : null;
      if (!venue) continue;

      minDoorClearMm = Math.min(minDoorClearMm, venue.clearDoorWidthMm);
      minTurnCircleMm = Math.min(minTurnCircleMm, venue.restroomTurnDiameterMm);

      const doorOk = venue.clearDoorWidthMm >= profile.minDoorWidthMm;
      const rampOk = venue.entryRampGradePct <= profile.maxGradePct;
      const wcOk = !profile.needsStepFreeRestroom || venue.restroomTurnDiameterMm >= 1525;
      const quietOk = !profile.needsQuietZone || venue.hasQuietRoom || venue.ambientNoiseDb <= profile.maxSensoryDb;

      if (!doorOk) {
        barrierFlags.push(`${venue.name} door ${venue.clearDoorWidthMm}mm < required ${profile.minDoorWidthMm}mm.`);
      }
      if (!rampOk) {
        barrierFlags.push(`${venue.name} entry ramp ${venue.entryRampGradePct}% > max ${profile.maxGradePct}%.`);
      }
      if (!wcOk) {
        cautionFlags.push(`${venue.name} restroom turning circle ${venue.restroomTurnDiameterMm}mm < 1525mm ADA.`);
      }
      if (!quietOk) {
        cautionFlags.push(`${venue.name} has no dedicated quiet room (${venue.ambientNoiseDb} dB).`);
      }

      stopAudits.push({
        venueId: venue.venueId,
        name: venue.name,
        clearDoorWidthMm: venue.clearDoorWidthMm,
        entryRampGradePct: venue.entryRampGradePct,
        restroomTurnDiameterMm: venue.restroomTurnDiameterMm,
        ambientNoiseDb: venue.ambientNoiseDb,
        hasQuietRoom: venue.hasQuietRoom,
        verifiedDate: venue.verifiedDate,
        sourceCitation: venue.sourceCitation,
        pass: doorOk && rampOk && wcOk,
      });
    }

    const finalBatteryWh = Math.max(0, startBatteryWh - totalEnergyWh);
    const finalBatteryPct = Number(((finalBatteryWh / profile.batteryCapacityWh) * 100).toFixed(1));
    const energyUsedPct = Number(((totalEnergyWh / profile.batteryCapacityWh) * 100).toFixed(1));
    const travelTimeMin = Math.round(totalDistM / (profile.speedMps * 60) + (route.segments.some((s) => s.liftId) ? 3 : 0));

    if (finalBatteryPct < profile.minBatteryReservePct) {
      barrierFlags.push(
        `Arrival battery ${finalBatteryPct}% drops below safety reserve floor ${profile.minBatteryReservePct}%.`
      );
    }

    let verdict = "PASS";
    if (barrierFlags.length > 0) {
      verdict = "BLOCKED";
    } else if (cautionFlags.length > 0) {
      verdict = "CAUTION";
    }

    // Deterministic safety margin score (0-100)
    const gradeMargin = Math.max(0, Math.min(1, (profile.maxGradePct - peakGradePct) / Math.max(1, profile.maxGradePct)));
    const batteryMargin = Math.max(0, Math.min(1, (finalBatteryPct - profile.minBatteryReservePct) / 40));
    const noiseMargin = Math.max(0, Math.min(1, (profile.maxSensoryDb - peakNoiseDb + 10) / 25));
    const safetyScore = Math.round(
      verdict === "BLOCKED"
        ? Math.max(12, 38 - barrierFlags.length * 10)
        : 55 + gradeMargin * 20 + batteryMargin * 15 + noiseMargin * 10 - cautionFlags.length * 4
    );

    results.push({
      routeId: route.id,
      name: route.name,
      strategy: route.strategy,
      nodeIds: route.nodeIds,
      verdict,
      safetyScore: Math.max(0, Math.min(100, safetyScore)),
      totalDistM,
      travelTimeMin,
      peakGradePct: Number(peakGradePct.toFixed(1)),
      peakStepMm,
      peakNoiseDb,
      minDoorClearMm: minDoorClearMm === 9999 ? 1100 : minDoorClearMm,
      minTurnCircleMm: minTurnCircleMm === 9999 ? 1600 : minTurnCircleMm,
      energyUsedWh: Number(totalEnergyWh.toFixed(1)),
      energyUsedPct,
      arrivalBatteryPct: finalBatteryPct,
      liftFailures: liftFailures.map((l) => l.liftId),
      barrierFlags,
      cautionFlags,
      profileSamples,
      stopAudits,
      paretoOptimal: false,
    });
  }

  // Mark non-dominated Pareto routes among non-blocked routes (maximize safetyScore & arrivalBatteryPct, minimize travelTimeMin)
  const feasible = results.filter((r) => r.verdict !== "BLOCKED");
  for (const cand of feasible) {
    const dominated = feasible.some(
      (other) =>
        other.routeId !== cand.routeId &&
        other.safetyScore >= cand.safetyScore &&
        other.arrivalBatteryPct >= cand.arrivalBatteryPct &&
        other.travelTimeMin <= cand.travelTimeMin &&
        (other.safetyScore > cand.safetyScore ||
          other.arrivalBatteryPct > cand.arrivalBatteryPct ||
          other.travelTimeMin < cand.travelTimeMin)
    );
    cand.paretoOptimal = !dominated;
  }

  // Sort recommendation: PASS > CAUTION > BLOCKED, then highest safetyScore, then shortest time
  const rankOrder = { PASS: 0, CAUTION: 1, BLOCKED: 2 };
  const ranked = [...results].sort((a, b) => {
    if (rankOrder[a.verdict] !== rankOrder[b.verdict]) {
      return rankOrder[a.verdict] - rankOrder[b.verdict];
    }
    if (b.safetyScore !== a.safetyScore) return b.safetyScore - a.safetyScore;
    return a.travelTimeMin - b.travelTimeMin;
  });

  return {
    corridorId: corridor.id,
    standardRef: corridor.standardRef,
    recommendedRouteId: ranked[0]?.routeId || null,
    recommendedVerdict: ranked[0]?.verdict || "BLOCKED",
    routes: results,
    rankedOrder: ranked.map((r) => r.routeId),
    computedAt: new Date().toISOString(),
  };
}

// Web Worker message loop when executed inside an isolated Browser Worker
if (typeof self !== "undefined" && typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = (event) => {
    const { id, payload } = event.data || {};
    try {
      const result = evaluateRoutesPhysics(payload);
      self.postMessage({ id, ok: true, result });
    } catch (error) {
      self.postMessage({ id, ok: false, error: String(error?.message || error) });
    }
  };
}
