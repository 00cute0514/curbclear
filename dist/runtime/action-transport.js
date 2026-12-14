// Full nsdeploy-actions-v1 Hidden Iframe + MessageChannel Bridge Transport (MIT License, Team NoA)
// Wire-compatible with cognizant-ai-labs/agentic-web reference runtime action-transport.js.

import { ActionRegistry } from "./action-registry.js";

export const BRIDGE_PROTOCOL = "nsdeploy-actions-v1";

export function sameOriginAsset(baseHref, relativePath) {
  const baseUrl = new URL(baseHref);
  const resolved = new URL(relativePath, baseUrl);
  if (!["http:", "https:"].includes(resolved.protocol) || resolved.origin !== baseUrl.origin) {
    throw new Error("Action bridge assets must belong to their publishing origin.");
  }
  return resolved.href;
}

export class ActionBridgeClient {
  constructor(bridgeUrl, { timeoutMs = 8000 } = {}) {
    this.bridgeUrl = bridgeUrl;
    this.origin = new URL(bridgeUrl).origin;
    this.timeoutMs = timeoutMs;
    this.frame = null;
    this.port = null;
    this.pending = new Map();
    this.seq = 0;
    this.connected = false;
  }

  async connect() {
    if (this.connected && this.port) return;
    if (typeof document === "undefined" || typeof MessageChannel === "undefined") {
      throw new Error("ActionBridgeClient requires a browser DOM with MessageChannel.");
    }

    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.hidden = true;
      iframe.title = "Open Agentic Web Action Bridge";
      iframe.style.display = "none";
      iframe.src = this.bridgeUrl;
      this.frame = iframe;

      let settled = false;
      const cleanupListener = () => window.removeEventListener("message", onMessage);

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupListener();
        this.close();
        reject(new Error(`Action bridge timeout waiting for ${this.bridgeUrl}`));
      }, this.timeoutMs);

      const onMessage = (event) => {
        if (settled) return;
        if (event.source !== iframe.contentWindow) return;
        if (event.origin !== this.origin) return;
        if (event.data?.protocol !== BRIDGE_PROTOCOL || event.data?.type !== "ready") return;

        settled = true;
        clearTimeout(timer);
        cleanupListener();

        const channel = new MessageChannel();
        this.port = channel.port1;
        this.port.onmessage = (msgEvent) => {
          const msg = msgEvent.data || {};
          const waiter = this.pending.get(msg.id);
          if (!waiter) return;
          this.pending.delete(msg.id);
          clearTimeout(waiter.timer);
          if (msg.ok) {
            waiter.resolve(msg.value);
          } else {
            waiter.reject(new Error(msg.error || "Bridge action call failed."));
          }
        };
        this.port.start();
        iframe.contentWindow.postMessage(
          { protocol: BRIDGE_PROTOCOL, type: "connect" },
          this.origin,
          [channel.port2]
        );
        this.connected = true;
        resolve();
      };

      window.addEventListener("message", onMessage);
      document.body.appendChild(iframe);
    });
  }

  async request(type, payload = {}) {
    await this.connect();
    const id = `msg_${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Bridge call '${type}' timed out (outcome unknown).`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.port.postMessage({ ...structuredClone(payload), id, type });
    });
  }

  async catalog() {
    return await this.request("catalog", {});
  }

  async invoke(actionName, args = {}) {
    return await this.request("invoke", { name: actionName, args });
  }

  close() {
    for (const waiter of this.pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("Action bridge closed; outcome unknown."));
    }
    this.pending.clear();
    if (this.port) {
      try { this.port.close(); } catch {}
      this.port = null;
    }
    if (this.frame && this.frame.parentNode) {
      this.frame.parentNode.removeChild(this.frame);
    }
    this.frame = null;
    this.connected = false;
  }
}

export async function serveActionBridge() {
  const manifestUrl = new URL("./agent-manifest.json", window.location.href).href;
  const resp = await fetch(manifestUrl);
  if (!resp.ok) {
    throw new Error(`Bridge manifest HTTP ${resp.status}`);
  }
  const manifest = await resp.json();
  if (manifest?.actions?.version !== 1) {
    throw new Error("Bridge manifest requires actions.version === 1.");
  }

  const registry = new ActionRegistry();
  if (manifest.actions.module) {
    const modUrl = sameOriginAsset(manifestUrl, manifest.actions.module);
    const mod = await import(modUrl);
    if (typeof mod.registerActions === "function") {
      await mod.registerActions(registry);
    }
  }

  const peer = window.parent !== window ? window.parent : window.opener;
  if (!peer) {
    document.body.textContent = "Open this page through an Open Agentic Web Action Bridge client.";
    return;
  }

  let connected = false;
  const announceReady = () => {
    if (!connected) {
      peer.postMessage({ protocol: BRIDGE_PROTOCOL, type: "ready" }, "*");
    }
  };

  window.addEventListener("message", (event) => {
    if (
      connected ||
      event.source !== peer ||
      event.origin === "null" ||
      event.data?.protocol !== BRIDGE_PROTOCOL ||
      event.data?.type !== "connect" ||
      !event.ports ||
      event.ports.length !== 1
    ) {
      return;
    }
    connected = true;
    const callerOrigin = event.origin;
    const port = event.ports[0];

    port.onmessage = async (msgEvent) => {
      const msg = msgEvent.data || {};
      const id = msg.id;
      try {
        if (msg.type === "catalog") {
          const items = registry.list({ callerOrigin, bridgeOnly: true });
          port.postMessage({ id, ok: true, value: items });
          return;
        }
        if (msg.type === "invoke") {
          const result = await registry.invoke(msg.name, msg.args || {}, { callerOrigin });
          port.postMessage({ id, ok: true, value: result });
          return;
        }
        port.postMessage({ id, ok: false, error: `Unsupported bridge message type '${msg.type}'.` });
      } catch (error) {
        port.postMessage({ id, ok: false, error: String(error?.message || error) });
      }
    };
    port.start();
  });

  announceReady();
  const heartbeat = setInterval(() => {
    if (connected) {
      clearInterval(heartbeat);
    } else {
      announceReady();
    }
  }, 120);
}
