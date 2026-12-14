// Swiss Cartography SVG Renderers for CurbClear (Corridor Topology Map + Grade/Battery Physics Chart).
// Strictly avoids overlapping labels via deterministic anchor offsets and crisp transit line geometry.

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

const VERDICT_COLORS = {
  PASS: "#0f6b4a",
  CAUTION: "#b45309",
  BLOCKED: "#b91c1c",
};

export function renderCorridorMap(svg, { corridor, physics, selectedRouteId, liftsById = {}, onSelectRoute }) {
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 740 296");

  // Architectural Swiss grid backdrop
  const defs = el("defs");
  const pattern = el("pattern", { id: "grid20", width: "24", height: "24", patternUnits: "userSpaceOnUse" });
  pattern.append(el("path", { d: "M 24 0 L 0 0 0 24", fill: "none", stroke: "#eae8e0", "stroke-width": "1" }));
  defs.append(pattern);
  svg.append(defs);
  svg.append(el("rect", { x: 0, y: 0, width: 740, height: 296, fill: "#fbfaf6" }));
  svg.append(el("rect", { x: 0, y: 0, width: 740, height: 296, fill: "url(#grid20)" }));

  // Subtle compass / corridor header inside frame
  svg.append(
    el("text", { x: 18, y: 24, fill: "#4a4f57", "font-family": "IBM Plex Mono, monospace", "font-size": "11", "font-weight": "600" },
      `CORRIDOR TOPOLOGY · ${corridor.city.toUpperCase()} · ${corridor.standardRef.toUpperCase()}`)
  );

  const nodeById = new Map(corridor.nodes.map((n) => [n.id, n]));
  const resultById = new Map((physics?.routes || []).map((r) => [r.routeId, r]));

  // Draw non-selected routes first, selected route last on top
  const orderedRoutes = [...corridor.routes].sort((a, b) =>
    a.id === selectedRouteId ? 1 : b.id === selectedRouteId ? -1 : 0
  );

  for (const route of orderedRoutes) {
    const res = resultById.get(route.id);
    const isSelected = route.id === selectedRouteId;
    const color = isSelected
      ? (VERDICT_COLORS[res?.verdict] || "#0b4f9e")
      : "#b8b5aa";
    const strokeWidth = isSelected ? 5 : 2.5;
    const dash = res?.verdict === "BLOCKED" ? (isSelected ? "8 5" : "5 5") : "none";

    const group = el("g", { class: "route-group", style: "cursor:pointer" });
    group.addEventListener("click", () => onSelectRoute?.(route.id));

    for (let i = 0; i < route.segments.length; i += 1) {
      const seg = route.segments[i];
      const a = nodeById.get(seg.from);
      const b = nodeById.get(seg.to);
      if (!a || !b) continue;

      // Slight vertical lane offset for parallel segments sharing same endpoints (routes B & C)
      const laneOffset = route.strategy === "calm_redundant" && i === 0 ? 9 : 0;
      const x1 = a.x;
      const y1 = a.y * 0.88 + 6 + laneOffset;
      const x2 = b.x;
      const y2 = b.y * 0.88 + 6 + laneOffset;

      group.append(
        el("line", {
          x1,
          y1,
          x2,
          y2,
          stroke: color,
          "stroke-width": strokeWidth,
          "stroke-linecap": "round",
          "stroke-dasharray": dash,
          opacity: isSelected ? "1" : "0.72",
        })
      );

      // Show crisp grade pill on selected route segments only (zero overlap!)
      if (isSelected) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - 12;
        const pillText = `${seg.gradePct.toFixed(1)}% · ${seg.distM}m`;
        const pillW = 84;
        group.append(
          el("rect", {
            x: mx - pillW / 2,
            y: my - 11,
            width: pillW,
            height: 19,
            rx: 3,
            fill: "#ffffff",
            stroke: color,
            "stroke-width": "1.2",
          })
        );
        group.append(
          el("text", {
            x: mx,
            y: my + 2,
            "text-anchor": "middle",
            fill: "#141619",
            "font-family": "IBM Plex Mono, monospace",
            "font-size": "10",
            "font-weight": "600",
          }, pillText)
        );
      }
    }
    svg.append(group);
  }

  // Draw station/venue nodes with clean non-overlapping labels
  for (const node of corridor.nodes) {
    const lift = node.liftId ? liftsById[node.liftId] : null;
    const isOutage = lift?.status === "outage";
    const isDegraded = lift?.status === "degraded";
    const isEndpoint = node.id === corridor.nodes[0].id || node.id === corridor.nodes[corridor.nodes.length - 1].id;

    const ringColor = isOutage ? "#b91c1c" : isDegraded ? "#b45309" : isEndpoint ? "#0b4f9e" : "#141619";

    svg.append(
      el("circle", {
        cx: node.x,
        cy: node.y * 0.88 + 6,
        r: isEndpoint ? 9 : 7,
        fill: "#ffffff",
        stroke: ringColor,
        "stroke-width": isEndpoint ? 3.5 : 2.5,
      })
    );
    if (isOutage) {
      svg.append(
        el("text", {
          x: node.x,
          y: node.y * 0.88 + 9.5,
          "text-anchor": "middle",
          fill: "#b91c1c",
          "font-family": "IBM Plex Mono, monospace",
          "font-size": "10",
          "font-weight": "700",
        }, "!")
      );
    }

    // Place endpoint labels above the node (clear of descending/ascending route lines)
    // and interior nodes above if upper, below if lower, to guarantee zero collisions.
    const yScaled = node.y * 0.88 + 6;
    const isUpper = node.y < 130;
    const labelAbove = isEndpoint || isUpper;
    const labelY = labelAbove ? yScaled - 16 : yScaled + 21;
    svg.append(
      el("text", {
        x: node.x,
        y: labelY,
        "text-anchor": "middle",
        fill: "#141619",
        "font-family": "IBM Plex Sans, sans-serif",
        "font-size": "11.5",
        "font-weight": isEndpoint ? "700" : "600",
      }, node.label)
    );

    if (lift) {
      const tagY = isUpper ? yScaled - 29 : yScaled + 34;
      const badgeColor = isOutage ? "#b91c1c" : isDegraded ? "#b45309" : "#0f6b4a";
      const badgeText = isOutage ? "LIFT OUTAGE" : isDegraded ? "LIFT DEGRADED" : "LIFT OK";
      svg.append(
        el("text", {
          x: node.x,
          y: tagY,
          "text-anchor": "middle",
          fill: badgeColor,
          "font-family": "IBM Plex Mono, monospace",
          "font-size": "9.5",
          "font-weight": "600",
        }, badgeText)
      );
    }
  }

  // Legend row in bottom-left corner
  const legendItems = [
    { label: "PASS", color: "#0f6b4a", dash: "none" },
    { label: "CAUTION", color: "#b45309", dash: "none" },
    { label: "BLOCKED", color: "#b91c1c", dash: "6 3" },
  ];
  let lx = 18;
  for (const item of legendItems) {
    svg.append(el("line", { x1: lx, y1: 282, x2: lx + 18, y2: 282, stroke: item.color, "stroke-width": 3, "stroke-dasharray": item.dash }));
    svg.append(el("text", { x: lx + 23, y: 285, fill: "#4a4f57", "font-family": "IBM Plex Mono, monospace", "font-size": "10", "font-weight": "600" }, item.label));
    lx += 94;
  }
}

export function renderPhysicsChart(svg, { routeResult, profile }) {
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 740 144");
  svg.append(el("rect", { x: 0, y: 0, width: 740, height: 144, fill: "#ffffff" }));

  if (!routeResult || !routeResult.profileSamples?.length) return;

  const padL = 52;
  const padR = 54;
  const padT = 24;
  const padB = 26;
  const chartW = 740 - padL - padR;
  const chartH = 144 - padT - padB;

  const samples = routeResult.profileSamples;
  const maxDist = Math.max(100, samples[samples.length - 1].distM);
  const maxGradeAxis = 10; // 0..10% grade left axis

  const xOf = (d) => padL + (d / maxDist) * chartW;
  const yGrade = (g) => padT + chartH - (Math.min(maxGradeAxis, g) / maxGradeAxis) * chartH;
  const yBatt = (pct) => padT + chartH - (Math.min(100, Math.max(0, pct)) / 100) * chartH;

  // Horizontal reference grid lines
  for (const pct of [0, 50, 100]) {
    const y = yBatt(pct);
    svg.append(el("line", { x1: padL, y1: y, x2: padL + chartW, y2: y, stroke: "#eceae2", "stroke-width": 1 }));
  }

  // User max grade ceiling line (dashed crimson) with clean pill label on right side (zero overlap with battery curve)
  const capY = yGrade(profile.maxGradePct);
  svg.append(
    el("line", {
      x1: padL,
      y1: capY,
      x2: padL + chartW,
      y2: capY,
      stroke: "#b91c1c",
      "stroke-width": 1.2,
      "stroke-dasharray": "4 4",
    })
  );
  svg.append(
    el("rect", {
      x: padL + chartW - 134,
      y: Math.max(padT + 1, capY - 15),
      width: 130,
      height: 14,
      rx: 2,
      fill: "rgba(255,255,255,0.94)",
      stroke: "#f1c0c0",
      "stroke-width": 0.8,
    })
  );
  svg.append(
    el("text", {
      x: padL + chartW - 69,
      y: Math.max(padT + 11, capY - 5),
      "text-anchor": "middle",
      fill: "#b91c1c",
      "font-family": "IBM Plex Mono, monospace",
      "font-size": "9",
      "font-weight": "600",
    }, `MAX GRADE CAP ${profile.maxGradePct.toFixed(1)}%`)
  );

  // Grade step bars per segment
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const curr = samples[i];
    const bx = xOf(prev.distM);
    const bw = Math.max(4, xOf(curr.distM) - bx - 4);
    const by = yGrade(curr.gradePct);
    const bh = padT + chartH - by;
    const over = curr.gradePct > profile.maxGradePct;
    svg.append(
      el("rect", {
        x: bx + 2,
        y: by,
        width: bw,
        height: bh,
        fill: over ? "rgba(185, 28, 28, 0.22)" : "rgba(11, 79, 158, 0.16)",
        stroke: over ? "#b91c1c" : "#0b4f9e",
        "stroke-width": 1,
      })
    );
  }

  // Battery reserve curve (emerald line)
  const battPts = samples.map((s) => `${xOf(s.distM).toFixed(1)},${yBatt(s.batteryPct).toFixed(1)}`).join(" ");
  svg.append(
    el("polyline", {
      points: battPts,
      fill: "none",
      stroke: "#0f6b4a",
      "stroke-width": 2.6,
      "stroke-linejoin": "round",
    })
  );
  for (const s of samples) {
    svg.append(el("circle", { cx: xOf(s.distM), cy: yBatt(s.batteryPct), r: 3.5, fill: "#0f6b4a" }));
  }

  // Axes & labels
  svg.append(el("line", { x1: padL, y1: padT, x2: padL, y2: padT + chartH, stroke: "#8d929a", "stroke-width": 1 }));
  svg.append(el("line", { x1: padL, y1: padT + chartH, x2: padL + chartW, y2: padT + chartH, stroke: "#8d929a", "stroke-width": 1 }));

  svg.append(el("text", { x: 10, y: 15, fill: "#0b4f9e", "font-family": "IBM Plex Mono, monospace", "font-size": "10", "font-weight": "600" }, "GRADE % (BARS)"));
  svg.append(el("text", { x: 730, y: 15, "text-anchor": "end", fill: "#0f6b4a", "font-family": "IBM Plex Mono, monospace", "font-size": "10", "font-weight": "600" }, `BATTERY % (LINE · END ${routeResult.arrivalBatteryPct}%)`));

  svg.append(el("text", { x: padL - 6, y: padT + 4, "text-anchor": "end", fill: "#4a4f57", "font-family": "IBM Plex Mono, monospace", "font-size": "9.5" }, "10%"));
  svg.append(el("text", { x: padL - 6, y: padT + chartH, "text-anchor": "end", fill: "#4a4f57", "font-family": "IBM Plex Mono, monospace", "font-size": "9.5" }, "0%"));
  svg.append(el("text", { x: padL + chartW + 6, y: padT + 4, fill: "#0f6b4a", "font-family": "IBM Plex Mono, monospace", "font-size": "9.5" }, "100%"));
  svg.append(el("text", { x: padL + chartW + 6, y: padT + chartH, fill: "#0f6b4a", "font-family": "IBM Plex Mono, monospace", "font-size": "9.5" }, "0%"));

  // X-axis checkpoint distance ticks
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const anchor = i === 0 ? "start" : i === samples.length - 1 ? "end" : "middle";
    svg.append(
      el("text", {
        x: xOf(s.distM),
        y: padT + chartH + 16,
        "text-anchor": anchor,
        fill: "#4a4f57",
        "font-family": "IBM Plex Mono, monospace",
        "font-size": "9.5",
      }, `${s.distM}m`)
    );
  }
}
