// @open-agentic/curbclear-badge (MIT License, Team NoA)
// Drop-in Shadow DOM Web Component for any Open Agentic Website to display
// verified physical accessibility measurements & OAW MVP 0.3 bridge readiness.

export class CurbClearBadge extends HTMLElement {
  static get observedAttributes() {
    return ["venue", "door-mm", "grade-pct", "turn-mm", "noise-db", "verified", "manifest-url"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback() {
    this.render();
  }

  render() {
    const venue = this.getAttribute("venue") || "SFMOMA Howard Street Entry";
    const doorMm = this.getAttribute("door-mm") || "1140";
    const gradePct = this.getAttribute("grade-pct") || "2.5";
    const turnMm = this.getAttribute("turn-mm") || "1700";
    const noiseDb = this.getAttribute("noise-db") || "54";
    const verified = this.getAttribute("verified") || "2026-12-08";
    const manifestUrl = this.getAttribute("manifest-url") || "./agent-manifest.json";

    const passAda = Number(doorMm) >= 815 && Number(gradePct) <= 5.0 && Number(turnMm) >= 1525;

    this.shadowRoot.innerHTML = "";
    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: block;
        font-family: "IBM Plex Sans", system-ui, -apple-system, sans-serif;
        color: #141619;
      }
      .card {
        background: #ffffff;
        border: 1px solid #d0cec4;
        border-left: 4px solid ${passAda ? "#0f6b4a" : "#b45309"};
        border-radius: 4px;
        padding: 12px 14px;
        box-sizing: border-box;
      }
      .top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
      }
      .title {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: -0.01em;
      }
      .pill {
        font-family: "IBM Plex Mono", ui-monospace, monospace;
        font-size: 10px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 2px;
        text-transform: uppercase;
        background: ${passAda ? "#e6f4ee" : "#fef3c7"};
        color: ${passAda ? "#0f6b4a" : "#92400e"};
        border: 1px solid ${passAda ? "#a7d7c5" : "#f5c26b"};
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
        margin-bottom: 8px;
      }
      .cell {
        background: #f6f5f0;
        border: 1px solid #e2e0d7;
        padding: 6px 8px;
        border-radius: 2px;
      }
      .k {
        display: block;
        font-size: 10px;
        color: #555b64;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .v {
        font-family: "IBM Plex Mono", ui-monospace, monospace;
        font-size: 12px;
        font-weight: 600;
        color: #141619;
      }
      .foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-family: "IBM Plex Mono", ui-monospace, monospace;
        font-size: 10px;
        color: #4a4f57;
      }
      .foot a {
        color: #0b4f9e;
        text-decoration: none;
        font-weight: 600;
      }
      .foot a:hover {
        text-decoration: underline;
      }
    `;

    const card = document.createElement("div");
    card.className = "card";

    const top = document.createElement("div");
    top.className = "top";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = venue;
    const pill = document.createElement("span");
    pill.className = "pill";
    pill.textContent = passAda ? "OAW 0.3 · ADA STEP-FREE" : "OAW 0.3 · CHECK LIMITS";
    top.append(title, pill);

    const grid = document.createElement("div");
    grid.className = "grid";
    for (const [k, v] of [
      ["Door Clear", `${doorMm} mm`],
      ["Entry Grade", `${gradePct}%`],
      ["WC Turn", `${turnMm} mm`],
      ["Ambient", `${noiseDb} dB`],
    ]) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const ks = document.createElement("span");
      ks.className = "k";
      ks.textContent = k;
      const vs = document.createElement("span");
      vs.className = "v";
      vs.textContent = v;
      cell.append(ks, vs);
      grid.append(cell);
    }

    const foot = document.createElement("div");
    foot.className = "foot";
    const ver = document.createElement("span");
    ver.textContent = `Audited ${verified} · Bridge Ready`;
    const link = document.createElement("a");
    link.href = manifestUrl;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "agent-manifest.json";
    foot.append(ver, link);

    card.append(top, grid, foot);
    this.shadowRoot.append(style, card);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("curbclear-badge")) {
  customElements.define("curbclear-badge", CurbClearBadge);
}
