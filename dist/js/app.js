// CurbClear Interactive Swiss-Grid Application Controller (MIT License, Team NoA).
import { CORRIDORS, MOBILITY_PRESETS } from "../data/corridors.js";
import { VENUE_CATALOG, LIFT_TELEMETRY } from "../data/peer-catalogs.js";
import { ActionRegistry } from "../runtime/action-registry.js";
import { OawEngine } from "../runtime/engine.js";
import { INFERENCE_PROVIDERS } from "../runtime/byok-router.js";
import { ReceiptLedger } from "../runtime/receipt-crypto.js";
import { createSiteState, registerActions } from "./site-actions.js";
import { renderCorridorMap, renderPhysicsChart } from "./ui-canvas.js";

const PRIMARY_LIFT_BY_CORRIDOR = {
  sf_civic_soma: "lift_sf_transit_gondola",
  seoul_gwanghwamun: "lift_kr_museum_deck",
  london_southbank: "lift_uk_rfh_river",
};

const state = createSiteState();
const registry = new ActionRegistry();
registerActions(registry, state);

let engine = null;
let currentPhysics = null;
let currentVenues = { ...VENUE_CATALOG };
let currentLifts = { ...LIFT_TELEMETRY };
let peerAuditCompleted = false;
let lastTamperedIndex = new Set();

const $ = (id) => document.getElementById(id);

function showConsentModal(card) {
  return new Promise((resolve) => {
    const dlg = $("consentDialog");
    $("cdPeerName").textContent = card.peerName;
    $("cdOrigin").textContent = card.destinationOrigin;
    $("cdLength").textContent = `${card.requestLength}/${card.maxChars} chars`;
    $("cdPreview").textContent = card.requestPreview;
    $("cdBlockedKeys").textContent = `${card.blockedSlyKeys.length} keys (${card.blockedSlyKeys.slice(0, 4).join(", ")}...)`;

    const cleanup = (decision) => {
      $("cdApprove").removeEventListener("click", onApprove);
      $("cdDecline").removeEventListener("click", onDecline);
      dlg.removeEventListener("cancel", onCancel);
      if (dlg.open) dlg.close();
      resolve(decision);
    };
    const onApprove = () => cleanup(true);
    const onDecline = () => cleanup(false);
    const onCancel = (e) => {
      e.preventDefault();
      cleanup(false);
    };

    $("cdApprove").addEventListener("click", onApprove);
    $("cdDecline").addEventListener("click", onDecline);
    dlg.addEventListener("cancel", onCancel);
    dlg.showModal();
    $("consentHeading").focus();
  });
}

function showConfirmModal(proposal) {
  return new Promise((resolve) => {
    const dlg = $("confirmDialog");
    $("cfOrigin").textContent = proposal.origin;
    $("cfVersion").textContent = `v${proposal.expectedVersion}`;
    $("cfRoute").textContent = proposal.routeName + " (" + proposal.routeId + ")";
    $("cfMetrics").textContent = `${proposal.verdict} · ${proposal.peakGradePct}% grade · ${proposal.arrivalBatteryPct}% SOC`;

    const cleanup = (decision) => {
      $("cfConfirm").removeEventListener("click", onOk);
      $("cfCancel").removeEventListener("click", onNo);
      dlg.removeEventListener("cancel", onCancel);
      if (dlg.open) dlg.close();
      resolve(decision);
    };
    const onOk = () => cleanup(true);
    const onNo = () => cleanup(false);
    const onCancel = (e) => {
      e.preventDefault();
      cleanup(false);
    };

    $("cfConfirm").addEventListener("click", onOk);
    $("cfCancel").addEventListener("click", onNo);
    dlg.addEventListener("cancel", onCancel);
    dlg.showModal();
    $("confirmHeading").focus();
  });
}

function appendTraceItem(event) {
  const list = $("traceList");
  const card = document.createElement("div");
  let cls = "trace-item";
  if (["manifest.loaded", "consent.approved", "bridge.invoked", "worker.sri_verified", "receipt.signed", "workflow.completed"].includes(event.type)) {
    cls += " t-ok";
  } else if (["consent.requested", "confirm.requested"].includes(event.type)) {
    cls += " t-warn";
  } else if (["consent.denied", "egress.blocked", "confirm.cancelled"].includes(event.type)) {
    cls += " t-block";
  }
  card.className = cls;

  const meta = document.createElement("div");
  meta.className = "trace-meta";
  const left = document.createElement("span");
  left.textContent = `${event.type} · ${event.agent}`;
  const right = document.createElement("span");
  right.textContent = `#${engine.traceLog.length}`;
  meta.append(left, right);

  const summary = document.createElement("div");
  summary.className = "trace-summary";
  summary.textContent = event.summary;

  card.append(meta, summary);
  if (event.detail && Object.keys(event.detail).length > 0) {
    const pre = document.createElement("pre");
    pre.className = "trace-json";
    pre.textContent = JSON.stringify(event.detail, null, 2);
    card.append(pre);
  }
  list.prepend(card);
  $("traceCounter").textContent = `${engine.traceLog.length} events`;
}

function syncProfileControlsFromState() {
  const p = state.profile;
  $("slDoor").value = p.minDoorWidthMm;
  $("valDoor").textContent = `${p.minDoorWidthMm} mm`;
  $("slGrade").value = p.maxGradePct;
  $("valGrade").textContent = `${Number(p.maxGradePct).toFixed(1)}%`;
  $("slSoc").value = p.batterySocPct;
  $("valSoc").textContent = `${p.batterySocPct}%`;
  $("slStep").value = p.maxStepMm;
  $("valStep").textContent = `${p.maxStepMm} mm`;
  $("slNoise").value = p.maxSensoryDb;
  $("valNoise").textContent = `${p.maxSensoryDb} dB`;
  $("sealedNoteText").textContent = p.privateFields?.medicalNote || "Local mobility constraint note";

  for (const btn of document.querySelectorAll(".preset-btn")) {
    btn.classList.toggle("active", btn.dataset.preset === p.id);
  }
}

function updateInferenceBadge() {
  const st = engine.byokRouter.getPublicStatus();
  const pill = $("inferencePill");
  pill.hidden = st.mode !== "byok";
  $("keyForm").hidden = !pill.hidden;
  pill.textContent = st.mode === "byok" ? `BYOK · ${st.model}` : "Zero-Key Local Engine";
  pill.classList.toggle("byok", st.mode === "byok");
  $("askModeBadge").textContent = st.mode === "byok" ? `BYOK: ${st.providerId.toUpperCase()}` : "ZERO-KEY LOCAL";
}

function renderAllVisuals() {
  const corridor = CORRIDORS[state.corridorId];
  if (!currentPhysics) return;

  if (!state.selectedRouteId || !currentPhysics.routes.some((r) => r.routeId === state.selectedRouteId)) {
    state.selectedRouteId = currentPhysics.recommendedRouteId;
  }

  const selected = currentPhysics.routes.find((r) => r.routeId === state.selectedRouteId) || currentPhysics.routes[0];
  const recommended = currentPhysics.routes.find((r) => r.routeId === currentPhysics.recommendedRouteId) || currentPhysics.routes[0];

  // KPIs
  $("kpiVerdict").textContent = recommended.verdict;
  $("kpiRouteName").textContent = recommended.name;
  $("kpiRecCard").className = `kpi-card ${recommended.verdict === "PASS" ? "emerald" : recommended.verdict === "CAUTION" ? "amber" : "vermilion"}`;
  $("kpiGrade").textContent = `${selected.peakGradePct}% / ${selected.peakStepMm}mm`;
  $("kpiStep").textContent = `Cap ${Number(state.profile.maxGradePct).toFixed(1)}% · ${state.profile.maxStepMm}mm`;
  $("kpiBattery").textContent = `${selected.arrivalBatteryPct}%`;
  $("kpiEnergy").textContent = `${selected.energyUsedWh} Wh used · ${selected.totalDistM}m`;
  $("kpiLeaked").textContent = "0 B";
  $("planVerBadge").textContent = `PLAN v${engine.stateVersion}`;

  // SVGs
  renderCorridorMap($("corridorSvg"), {
    corridor,
    physics: currentPhysics,
    selectedRouteId: state.selectedRouteId,
    liftsById: currentLifts,
    onSelectRoute: (routeId) => {
      state.selectedRouteId = routeId;
      renderAllVisuals();
    },
  });
  renderPhysicsChart($("physicsSvg"), {
    routeResult: selected,
    profile: state.profile,
  });

  // Route Table
  const tbody = $("routeTableBody");
  tbody.innerHTML = "";
  for (const r of currentPhysics.routes) {
    const tr = document.createElement("tr");
    tr.className = `route-row${r.routeId === state.selectedRouteId ? " selected" : ""}`;
    tr.dataset.routeId = r.routeId;
    tr.addEventListener("click", () => {
      state.selectedRouteId = r.routeId;
      renderAllVisuals();
    });

    const vClass = r.verdict === "PASS" ? "badge-pass" : r.verdict === "CAUTION" ? "badge-caution" : "badge-blocked";
    const paretoTag = r.paretoOptimal ? ' <span class="badge badge-cobalt">PARETO</span>' : "";
    const cells = [
      `${r.name}${paretoTag}`,
      `<span class="badge ${vClass}">${r.verdict}</span>`,
      `<span class="mono">${r.safetyScore}/100</span>`,
      `<span class="mono">${r.peakGradePct}%</span>`,
      `<span class="mono">${r.minDoorClearMm}mm</span>`,
      `<span class="mono">${r.arrivalBatteryPct}%</span>`,
      `<span class="mono">${r.travelTimeMin}m</span>`,
    ];
    for (const html of cells) {
      const td = document.createElement("td");
      td.innerHTML = html;
      tr.append(td);
    }
    tbody.append(tr);
  }

  $("selectedRouteLabel").textContent = selected.name;
  const flagUl = $("selectedRouteFlags");
  flagUl.innerHTML = "";
  for (const err of selected.barrierFlags) {
    const li = document.createElement("li");
    li.className = "err";
    li.textContent = `BLOCKED: ${err}`;
    flagUl.append(li);
  }
  for (const warn of selected.cautionFlags) {
    const li = document.createElement("li");
    li.className = "warn";
    li.textContent = `CAUTION: ${warn}`;
    flagUl.append(li);
  }
  if (!selected.barrierFlags.length && !selected.cautionFlags.length) {
    const li = document.createElement("li");
    li.style.color = "var(--emerald)";
    li.textContent = `All ${selected.stopAudits.length} audited venues and path segments pass local constraints with zero barriers.`;
    flagUl.append(li);
  }

  // Update live Web Component demo badge to first venue in corridor
  const firstVenue = Object.values(currentVenues).find((v) => v.corridorId === state.corridorId);
  if (firstVenue) {
    const badge = $("liveBadgeDemo");
    badge.setAttribute("venue", firstVenue.name);
    badge.setAttribute("door-mm", String(firstVenue.clearDoorWidthMm));
    badge.setAttribute("grade-pct", String(firstVenue.entryRampGradePct));
    badge.setAttribute("turn-mm", String(firstVenue.restroomTurnDiameterMm));
    badge.setAttribute("noise-db", String(firstVenue.ambientNoiseDb));
    badge.setAttribute("verified", firstVenue.verifiedDate);
  }

  // Update lift outage button label
  const primaryLift = PRIMARY_LIFT_BY_CORRIDOR[state.corridorId];
  const outageActive = state.liftOutages.includes(primaryLift);
  $("btnLiftOutage").textContent = outageActive ? "Restore Primary Transit Lift" : "Inject Primary Lift Outage";
}

async function runLocalWorkerEvaluation() {
  const corridor = CORRIDORS[state.corridorId];
  engine.syncPrivateVault(state.profile);

  // Reflect local simulated lift outages for immediate reactive preview
  const liftsSnapshot = {};
  for (const [id, lift] of Object.entries(LIFT_TELEMETRY)) {
    if (lift.corridorId !== state.corridorId) continue;
    liftsSnapshot[id] = state.liftOutages.includes(id)
      ? { ...lift, status: "outage", note: "LIVE OUTAGE ALERT: Hydraulic fault — maintenance crew dispatched." }
      : { ...lift };
  }
  currentLifts = liftsSnapshot;

  const workerOut = await engine.workerRunner.runPhysics({
    corridor,
    profile: state.profile,
    venuesById: currentVenues,
    liftsById: currentLifts,
  });

  currentPhysics = workerOut.result;
  state.selectedRouteId = currentPhysics.recommendedRouteId;
  $("workerSriBadge").textContent = `WORKER SHA-384 VERIFIED`;
  $("workerSriBadge").title = workerOut.sriDigest;

  if (state.liftOutages.length > 0) {
    $("liveBanner").className = "status-banner outage";
    $("liveBannerText").textContent = `Lift outage active! Re-planned onto lift-free alternative: ${currentPhysics.routes.find((r) => r.routeId === currentPhysics.recommendedRouteId)?.name}.`;
  } else if (peerAuditCompleted) {
    $("liveBanner").className = "status-banner verified";
    $("liveBannerText").textContent = "Peer bridges verified via Consent Cards + nsdeploy-actions-v1 MessageChannel. 0 bytes of sly_data exported.";
  } else {
    $("liveBanner").className = "status-banner";
    $("liveBannerText").textContent = 'Local SRI-verified physics ready. Click "Run Multi-Agent Peer Audit" to trigger Consent Cards + nsdeploy-actions-v1 peer bridges.';
  }

  renderAllVisuals();
}

async function runFullPeerAudit(query = "Find the safest step-free route matching my local mobility constraints.", { interactiveConsent = true } = {}) {
  if ($("btnRunAudit").disabled) return;
  const controls = document.querySelectorAll(".workbench button:enabled, .workbench input:enabled, .topbar-controls :enabled");
  controls.forEach((control) => { control.disabled = true; });
  const output = $("assistantOutput");
  if (!output.childElementCount) output.replaceChildren();
  const reply = document.createElement("div");
  reply.textContent = "Checking peer permissions and calculating routes...";
  output.append(reply);
  output.scrollTop = output.scrollHeight;
  $("btnRunAudit").textContent = "Auditing Peers...";
  try {
    const res = await engine.runPlanningWorkflow({
      corridorId: state.corridorId,
      profile: state.profile,
      query,
      requireInteractiveConsent: interactiveConsent,
    });

    currentPhysics = res.physics;
    state.selectedRouteId = currentPhysics.recommendedRouteId;

    if (res.venuePeer.ok) {
      $("peerVenueRow").classList.add("verified");
      $("peerVenueBadge").className = "badge badge-pass";
      $("peerVenueBadge").textContent = "VERIFIED";
      const map = {};
      for (const v of res.venuePeer.bridgeResult.venues) {
        map[v.venueId] = { venueId: v.venueId, corridorId: state.corridorId, name: v.name, ...v.measurements, verifiedDate: v.verifiedDate, sourceCitation: v.sourceCitation };
      }
      currentVenues = { ...currentVenues, ...map };
    } else {
      $("peerVenueBadge").className = "badge badge-blocked";
      $("peerVenueBadge").textContent = "DECLINED";
    }

    if (res.transitPeer.ok) {
      $("peerTransitRow").classList.add("verified");
      $("peerTransitBadge").className = "badge badge-pass";
      $("peerTransitBadge").textContent = "VERIFIED";
      const map = {};
      for (const l of res.transitPeer.bridgeResult.lifts) {
        map[l.liftId] = l;
      }
      currentLifts = map;
    } else {
      $("peerTransitBadge").className = "badge badge-blocked";
      $("peerTransitBadge").textContent = "DECLINED";
    }

    peerAuditCompleted = res.venuePeer.ok && res.transitPeer.ok;
    reply.textContent = res.synthesis.text;
    if (res.sealResult) {
      reply.textContent += res.sealResult.ok
        ? "\nSigned Mobility Pass #" + res.sealResult.receipt.index + ". See Receipts for verification."
        : "\nNo pass was signed.";
    }
    output.scrollTop = output.scrollHeight;
    if (res.sealResult?.ok) await renderReceipts();
    $("liveBanner").className = state.liftOutages.length ? "status-banner outage" : peerAuditCompleted ? "status-banner verified" : "status-banner";
    $("liveBannerText").textContent = peerAuditCompleted
      ? `Multi-agent peer audit v${res.stateVersion} completed (${res.budgetsUsed.remoteCalls} MessageChannel bridges, 0 B sly_data leaked).`
      : `Peer audit completed with declined peer call; fail-closed fallback applied.`;

    renderAllVisuals();
    return res;
  } catch {
    reply.textContent = "Route audit failed. Check your connection and try again.";
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    $("btnRunAudit").textContent = "Run Multi-Agent Peer Audit";
  }
}

async function renderReceipts() {
  const mount = $("receiptsMount");
  const receipts = engine.receiptLedger.receipts;
  $("receiptCount").textContent = String(receipts.length);
  if (!receipts.length) {
    mount.innerHTML = '<div class="vault-note">No Mobility Pass sealed yet. Click <strong>Seal Mobility Pass (Confirm)</strong> to issue a signed receipt.</div>';
    return;
  }

  mount.innerHTML = "";
  for (let i = receipts.length - 1; i >= 0; i -= 1) {
    const r = receipts[i];
    const isTampered = lastTamperedIndex.has(i);
    const testCopy = isTampered
      ? { ...r, payload: { ...r.payload, peakGradePct: Number((r.payload.peakGradePct + 0.1).toFixed(1)) } }
      : r;
    const prevHash = i === 0 ? "0".repeat(64) : receipts[i - 1].chainHash;
    const verification = await ReceiptLedger.verifyReceipt(testCopy, prevHash);

    const card = document.createElement("div");
    card.className = `receipt-card${verification.valid ? "" : " tampered"}`;

    const head = document.createElement("div");
    head.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;";
    head.innerHTML = `<strong class="mono">PASS #${r.index} · ${r.payload.routeId}</strong><span class="badge ${verification.valid ? "badge-pass" : "badge-blocked"}">${verification.valid ? "ECDSA VALID" : "TAMPER DETECTED"}</span>`;
    card.append(head);

    const rows = [
      ["Verdict", `${r.payload.verdict} (Score ${r.payload.safetyScore}/100)`],
      ["Peak Grade", `${testCopy.payload.peakGradePct}%`],
      ["Arrival Battery", `${r.payload.arrivalBatteryPct}%`],
      ["sly_data Leaked", `${r.slyDataLeakedBytes} bytes`],
      ["SHA-256 Chain", `${r.chainHash.slice(0, 22)}...`],
      ["Verify Status", verification.reason],
    ];
    for (const [k, v] of rows) {
      const line = document.createElement("div");
      line.className = "kv-line";
      const ks = document.createElement("span");
      ks.className = "k";
      ks.textContent = k;
      const vs = document.createElement("span");
      vs.className = "v";
      vs.textContent = v;
      line.append(ks, vs);
      card.append(line);
    }

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex; gap:6px; margin-top:8px;";
    const tamperBtn = document.createElement("button");
    tamperBtn.type = "button";
    tamperBtn.className = isTampered ? "btn btn-sm btn-emerald" : "btn btn-sm btn-danger";
    tamperBtn.textContent = isTampered ? "Restore Original Byte" : "Simulate 1-Byte Tamper";
    tamperBtn.addEventListener("click", () => {
      if (lastTamperedIndex.has(i)) lastTamperedIndex.delete(i);
      else lastTamperedIndex.add(i);
      renderReceipts();
    });

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "btn btn-sm";
    dlBtn.textContent = "Export JSON";
    dlBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `curbclear-pass-${r.index}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });

    btnRow.append(tamperBtn, dlBtn);
    card.append(btnRow);
    mount.append(card);
  }
}

async function loadArtifactPreview(path) {
  const viewer = $("artifactViewer");
  viewer.textContent = `Fetching ${path}...`;
  try {
    const resp = await fetch(path);
    const text = await resp.text();
    viewer.textContent = text;
  } catch (err) {
    viewer.textContent = `Error loading ${path}: ${err.message}`;
  }
}

function switchTab(tabName) {
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  }
  for (const pane of document.querySelectorAll(".tab-pane")) {
    pane.classList.toggle("active", pane.id === `tab-${tabName}`);
  }
}

async function handleNaturalLanguageQuery(queryText) {
  const q = queryText.trim();
  if (!q) return;
  const low = q.toLowerCase();

  if (low.includes("seoul") || low.includes("gwanghwamun")) {
    state.corridorId = "seoul_gwanghwamun";
    $("corridorSelect").value = state.corridorId;
  } else if (low.includes("london") || low.includes("southbank") || low.includes("tate")) {
    state.corridorId = "london_southbank";
    $("corridorSelect").value = state.corridorId;
  }

  if (low.includes("manual")) {
    state.profile = structuredClone(MOBILITY_PRESETS.manual_chair);
    syncProfileControlsFromState();
  } else if (low.includes("sensory") || low.includes("quiet") || low.includes("64 db")) {
    state.profile = structuredClone(MOBILITY_PRESETS.sensory_calm);
    syncProfileControlsFromState();
  } else if (low.includes("stroller")) {
    state.profile = structuredClone(MOBILITY_PRESETS.double_stroller);
    syncProfileControlsFromState();
  }

  if (low.includes("outage") || low.includes("lift fails") || low.includes("offline")) {
    const primaryLift = PRIMARY_LIFT_BY_CORRIDOR[state.corridorId];
    await registry.invoke("inject_lift_outage", { liftId: primaryLift, outage: true });
  }

  const plan = await runFullPeerAudit(q, { interactiveConsent: true });

  if (plan && !plan.sealResult && low.includes("seal")) {
    await triggerSealPass();
  }
}

async function triggerSealPass() {
  if (!currentPhysics) return;
  const route = currentPhysics.routes.find((r) => r.routeId === state.selectedRouteId) || currentPhysics.routes[0];
  const res = await engine.sealMobilityPass({
    corridorId: state.corridorId,
    routeSummary: route,
    expectedVersion: engine.stateVersion,
    peerOrigins: [window.location.origin],
  });
  if (res.ok) {
    switchTab("receipts");
    await renderReceipts();
    $("assistantOutput").textContent = `Signed Mobility Pass #${res.receipt.index} (${res.receipt.signatureAlg}). SHA-256 chain hash: ${res.receipt.chainHash}. 0 bytes of sly_data included.`;
  }
}

async function bootApp() {
  engine = new OawEngine({
    actionRegistry: registry,
    onTrace: appendTraceItem,
    onConsentPrompt: showConsentModal,
    onConfirmWrite: showConfirmModal,
  });

  await engine.boot();
  updateInferenceBadge();
  syncProfileControlsFromState();
  await runLocalWorkerEvaluation();
  await loadArtifactPreview("./agent-manifest.json");

  // Corridor selector
  $("corridorSelect").addEventListener("change", async (e) => {
    state.corridorId = e.target.value;
    state.liftOutages = [];
    peerAuditCompleted = false;
    $("rogueAlertMount").innerHTML = "";
    $("peerVenueBadge").className = "badge badge-caution";
    $("peerVenueBadge").textContent = "STANDBY";
    $("peerTransitBadge").className = "badge badge-caution";
    $("peerTransitBadge").textContent = "STANDBY";
    await runLocalWorkerEvaluation();
  });

  // Preset buttons
  for (const btn of document.querySelectorAll(".preset-btn")) {
    btn.addEventListener("click", async () => {
      state.profile = structuredClone(MOBILITY_PRESETS[btn.dataset.preset]);
      syncProfileControlsFromState();
      await runLocalWorkerEvaluation();
    });
  }

  // Live vault sliders
  const bindSlider = (id, key, fmt) => {
    $(id).addEventListener("input", async (e) => {
      state.profile[key] = Number(e.target.value);
      syncProfileControlsFromState();
      await runLocalWorkerEvaluation();
    });
  };
  bindSlider("slDoor", "minDoorWidthMm");
  bindSlider("slGrade", "maxGradePct");
  bindSlider("slSoc", "batterySocPct");
  bindSlider("slStep", "maxStepMm");
  bindSlider("slNoise", "maxSensoryDb");

  // Core protocol actions
  $("btnRunAudit").addEventListener("click", () => runFullPeerAudit());

  $("btnLiftOutage").addEventListener("click", async () => {
    const primaryLift = PRIMARY_LIFT_BY_CORRIDOR[state.corridorId];
    const active = state.liftOutages.includes(primaryLift);
    await registry.invoke("inject_lift_outage", { liftId: primaryLift, outage: !active });
    engine.emitTrace("action.executed", "energy_budgeter", `${!active ? "Injected" : "Cleared"} live lift outage on ${primaryLift}`, {
      liftId: primaryLift,
      outage: !active,
    });
    await runLocalWorkerEvaluation();
  });

  $("btnRoguePeer").addEventListener("click", async () => {
    const report = await engine.simulateRoguePeerAttack();
    const mount = $("rogueAlertMount");
    mount.innerHTML = "";
    const box = document.createElement("div");
    box.className = "rogue-alert";
    box.innerHTML = `<strong>FAIL-CLOSED ROGUE PEER BLOCKED (${report.rogueOrigin})</strong><br>
      1) Origin Policy: <code>${report.originReason}</code><br>
      2) Egress Firewall: Blocked ${report.egressViolations.map((v) => v.id).join(", ")} (0 B leaked)<br>
      3) Prompt-Injection Scanner: Caught ${report.injectionFindings.map((f) => f.id).join(", ")}`;
    mount.append(box);
    switchTab("trace");
  });

  $("btnSealPass").addEventListener("click", triggerSealPass);

  // Ask form & sample chips
  $("askForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = $("askInput").value;
    $("askInput").value = "";
    await handleNaturalLanguageQuery(val);
  });
  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", () => handleNaturalLanguageQuery(chip.dataset.query));
  }

  // Right rail tabs & artifact buttons
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  }
  $("btnClearTrace").addEventListener("click", () => {
    $("traceList").innerHTML = "";
    $("traceCounter").textContent = "0 events shown";
  });
  for (const btn of document.querySelectorAll(".art-btn")) {
    btn.addEventListener("click", () => loadArtifactPreview(btn.dataset.art));
  }

  $("keyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("quickKey");
    try {
      engine.byokRouter.saveProfile({ providerId: "zero_key", apiKey: input.value });
      engine.syncPrivateVault(state.profile);
      updateInferenceBadge();
      input.value = "";
    } catch {
      input.setCustomValidity("Use an Otari, OpenRouter or OpenAI key, or select your provider in Model settings.");
      input.reportValidity();
    }
  });
  $("quickKey").addEventListener("input", (event) => event.target.setCustomValidity(""));

  // BYOK Settings Modal
  const syncByokInputs = (providerId) => {
    const spec = INFERENCE_PROVIDERS[providerId];
    if (spec) {
      $("byokBaseUrl").value = spec.baseUrl;
      $("byokModel").value = spec.defaultModel;
    }
  };
  $("btnByokSettings").addEventListener("click", () => {
    const p = engine.byokRouter.profile;
    $("byokProvider").value = p.providerId;
    $("byokBaseUrl").value = p.baseUrl;
    $("byokModel").value = p.model;
    $("byokKey").value = p.apiKey;
    $("quickKey").value = "";
    $("byokError").textContent = "";
    $("byokDialog").showModal();
  });
  $("byokProvider").addEventListener("change", (e) => {
    $("byokKey").value = "";
    syncByokInputs(e.target.value);
  });
  $("byokDialog").addEventListener("close", () => { $("byokKey").value = ""; });
  $("byokKey").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("byokSave").click();
  });
  $("byokClose").addEventListener("click", () => $("byokDialog").close());
  $("byokSave").addEventListener("click", () => {
    try {
      engine.byokRouter.saveProfile({
        providerId: $("byokProvider").value,
        model: $("byokModel").value,
        apiKey: $("byokKey").value,
      });
      engine.syncPrivateVault(state.profile);
      updateInferenceBadge();
      $("byokError").textContent = "";
      $("byokDialog").close();
    } catch (err) {
      $("byokError").textContent = err.message;
    }
  });
  $("byokDelete").addEventListener("click", () => {
    engine.byokRouter.deleteProfile();
    engine.syncPrivateVault(state.profile);
    updateInferenceBadge();
    $("byokKey").value = "";
    $("byokProvider").value = "zero_key";
    syncByokInputs("zero_key");
    $("byokDialog").close();
  });

  // §6 Conformance Lab Modal
  $("btnConformanceLab").addEventListener("click", () => {
    $("labDialog").showModal();
  });
  $("labClose").addEventListener("click", () => $("labDialog").close());
  $("labRun").addEventListener("click", async () => {
    $("labRun").disabled = true;
    $("labSummaryBadge").textContent = "RUNNING...";
    try {
      const report = await engine.runSection6ConformanceChecks({
        corridorId: state.corridorId,
        profile: state.profile,
      });
      $("labSummaryBadge").className = `badge ${report.allPassed ? "badge-pass" : "badge-blocked"}`;
      $("labSummaryBadge").textContent = `${report.passed}/${report.total} PASSED`;
      const mount = $("labResultsMount");
      mount.innerHTML = "";
      for (const c of report.checks) {
        const row = document.createElement("div");
        row.className = "check-row";
        row.innerHTML = `<div><strong class="mono">§${c.id}</strong> ${c.title}<div style="font-size:11px; color:var(--ink-muted); margin-top:2px;">${c.evidence}</div></div><span class="badge ${c.pass ? "badge-pass" : "badge-blocked"}">${c.pass ? "PASS" : "FAIL"}</span>`;
        mount.append(row);
      }
    } finally {
      $("labRun").disabled = false;
    }
  });
}

window.addEventListener("DOMContentLoaded", () => {
  bootApp().catch((err) => {
    console.error("CurbClear boot error:", err);
    const out = $("assistantOutput");
    if (out) out.textContent = `Boot error: ${err.message}`;
  });
});
