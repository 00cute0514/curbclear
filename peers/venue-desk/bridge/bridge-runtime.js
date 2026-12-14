// Self-contained nsdeploy-actions-v1 bridge server so this peer folder works both
// co-hosted under /peers/venue-desk/ and as a standalone cross-origin website.

const PROTOCOL = "nsdeploy-actions-v1";

function createMiniRegistry() {
  const actions = new Map();
  return {
    register(def) {
      actions.set(def.name, def);
    },
    list(callerOrigin) {
      const out = [];
      for (const d of actions.values()) {
        if (d.availability !== "bridge") continue;
        const origins = Array.isArray(d.callerOrigins) ? d.callerOrigins : [];
        if (d.effect !== "read" && origins.includes("*")) continue;
        if (!origins.includes("*") && !origins.includes(callerOrigin)) continue;
        out.push({ name: d.name, description: d.description, effect: d.effect, inputSchema: d.inputSchema });
      }
      return out;
    },
    async invoke(name, args, callerOrigin) {
      const d = actions.get(name);
      if (!d) throw new Error(`Unknown bridge action '${name}'.`);
      const origins = Array.isArray(d.callerOrigins) ? d.callerOrigins : [];
      if (d.effect !== "read" && origins.includes("*")) throw new Error("Wildcard write forbidden.");
      if (!origins.includes("*") && !origins.includes(callerOrigin)) {
        throw new Error(`Caller origin '${callerOrigin}' not allowed.`);
      }
      return await d.execute(args || {}, { callerOrigin });
    },
  };
}

async function boot() {
  const manifestUrl = new URL("./agent-manifest.json", window.location.href).href;
  const resp = await fetch(manifestUrl);
  const manifest = await resp.json();
  const registry = createMiniRegistry();
  const mod = await import(new URL(manifest.actions.module, manifestUrl).href);
  await mod.registerActions(registry);

  const peer = window.parent !== window ? window.parent : window.opener;
  if (!peer) {
    document.body.textContent = "Civic Venue Accessibility Desk Action Bridge (open via an Open Agentic Web caller).";
    return;
  }

  let connected = false;
  const announce = () => {
    if (!connected) peer.postMessage({ protocol: PROTOCOL, type: "ready" }, "*");
  };

  window.addEventListener("message", (event) => {
    if (
      connected ||
      event.source !== peer ||
      event.origin === "null" ||
      event.data?.protocol !== PROTOCOL ||
      event.data?.type !== "connect" ||
      !event.ports?.length
    ) {
      return;
    }
    connected = true;
    const callerOrigin = event.origin;
    const port = event.ports[0];
    port.onmessage = async (msgEvent) => {
      const { id, type, name, args } = msgEvent.data || {};
      try {
        if (type === "catalog") {
          port.postMessage({ id, ok: true, value: registry.list(callerOrigin) });
          return;
        }
        if (type === "invoke") {
          const val = await registry.invoke(name, args, callerOrigin);
          port.postMessage({ id, ok: true, value: val });
          return;
        }
        port.postMessage({ id, ok: false, error: `Unsupported type '${type}'.` });
      } catch (err) {
        port.postMessage({ id, ok: false, error: String(err?.message || err) });
      }
    };
    port.start();
  });

  announce();
  const timer = setInterval(() => {
    if (connected) clearInterval(timer);
    else announce();
  }, 120);
}

boot().catch((err) => {
  document.body.textContent = `Bridge error: ${err.message}`;
});
