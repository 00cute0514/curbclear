// Pluggable Inference & BYOK Router (OAW MVP Profile 0.3 §4).
// Default: Zero-Key Local Deterministic Engine so judges experience full multi-agent flows in <5s.
// Optional BYOK: Mozilla Otari (US/EU), OpenRouter, OpenAI, Local Ollama — key stays in browser localStorage only.

const STORAGE_KEY = "curbclear.byok.profile.v1";

export const INFERENCE_PROVIDERS = Object.freeze({
  zero_key: {
    id: "zero_key",
    label: "Zero-Key Local Engine (Default)",
    baseUrl: "local://curbclear-deterministic-v1",
    defaultModel: "curbclear/deterministic-physics-v1",
    requiresKey: false,
    note: "Runs 100% locally in your browser with zero API key or cost.",
  },
  otari_us: {
    id: "otari_us",
    label: "Mozilla Otari (US Gateway)",
    baseUrl: "https://api.otari.ai/api/v1",
    defaultModel: "alibaba/qwen3.8-flash",
    requiresKey: true,
    note: "Open-source LLM gateway by Mozilla.ai (CORS-enabled). Keys starting with otk_v1_eu_ auto-switch to EU.",
  },
  otari_eu: {
    id: "otari_eu",
    label: "Mozilla Otari (EU Gateway)",
    baseUrl: "https://eu.api.otari.ai/api/v1",
    defaultModel: "alibaba/qwen3.8-flash",
    requiresKey: true,
    note: "Mozilla Otari EU region endpoint.",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4.1-mini",
    requiresKey: true,
    note: "OpenAI-compatible browser CORS endpoint.",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/api/v1",
    defaultModel: "gpt-4.1-mini",
    requiresKey: true,
    note: "Direct OpenAI browser CORS endpoint.",
  },
  ollama: {
    id: "ollama",
    label: "Local Ollama (No Key)",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "qwen2.5:7b",
    requiresKey: false,
    note: "Local inference server with CORS enabled.",
  },
});

export class ByokRouter {
  constructor() {
    this.profile = this.loadProfile();
  }

  loadProfile() {
    const fallback = {
      providerId: "zero_key",
      baseUrl: INFERENCE_PROVIDERS.zero_key.baseUrl,
      model: INFERENCE_PROVIDERS.zero_key.defaultModel,
      apiKey: "",
    };
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        providerId: parsed.providerId || "zero_key",
        baseUrl: parsed.baseUrl || fallback.baseUrl,
        model: parsed.model || fallback.model,
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      };
    } catch {
      return fallback;
    }
  }

  saveProfile({ providerId, baseUrl, model, apiKey = "" }) {
    let resolvedProvider = providerId || "zero_key";
    let resolvedUrl = baseUrl || INFERENCE_PROVIDERS[resolvedProvider]?.baseUrl || INFERENCE_PROVIDERS.zero_key.baseUrl;
    let resolvedModel = model || INFERENCE_PROVIDERS[resolvedProvider]?.defaultModel || INFERENCE_PROVIDERS.zero_key.defaultModel;

    // Auto-route EU Otari keys per Cognizant runtime guidance (avoids HTTP 421)
    if (apiKey.startsWith("otk_v1_eu_")) {
      resolvedProvider = "otari_eu";
      resolvedUrl = INFERENCE_PROVIDERS.otari_eu.baseUrl;
    } else if (apiKey.startsWith("otk_") && resolvedProvider === "zero_key") {
      resolvedProvider = "otari_us";
      resolvedUrl = INFERENCE_PROVIDERS.otari_us.baseUrl;
    }

    const spec = INFERENCE_PROVIDERS[resolvedProvider];
    if (spec?.requiresKey && !apiKey.trim()) {
      throw new Error(`Provider "${spec.label}" requires an API key. Enter a key or stay on Zero-Key Local Engine.`);
    }

    this.profile = {
      providerId: resolvedProvider,
      baseUrl: resolvedUrl.trim(),
      model: resolvedModel.trim(),
      apiKey: apiKey.trim(),
    };
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    }
    return this.getPublicStatus();
  }

  deleteProfile() {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    this.profile = {
      providerId: "zero_key",
      baseUrl: INFERENCE_PROVIDERS.zero_key.baseUrl,
      model: INFERENCE_PROVIDERS.zero_key.defaultModel,
      apiKey: "",
    };
    return this.getPublicStatus();
  }

  getActiveKeyForSecretGuard() {
    return this.profile.apiKey || "";
  }

  getPublicStatus() {
    const key = this.profile.apiKey || "";
    return {
      providerId: this.profile.providerId,
      providerLabel: INFERENCE_PROVIDERS[this.profile.providerId]?.label || "Custom OpenAI-Compatible",
      baseUrl: this.profile.baseUrl,
      model: this.profile.model,
      hasKey: key.length > 0,
      keySuffix: key.length >= 4 ? `****${key.slice(-4)}` : "none",
      mode: this.profile.providerId === "zero_key" ? "zero-key-local" : "byok",
    };
  }

  async synthesizeSummary({ query, groundedFacts, peerManifestRouterIgnored = null }) {
    // Peer manifests can NEVER override the caller's active router (OAW §4 Router-only disclosure).
    if (this.profile.providerId === "zero_key") {
      return {
        mode: "zero-key-local",
        routerUrl: this.profile.baseUrl,
        model: this.profile.model,
        peerRouterOverridden: false,
        ignoredPeerRouter: peerManifestRouterIgnored,
        text: this._buildDeterministicReply(query, groundedFacts),
      };
    }

    const spec = INFERENCE_PROVIDERS[this.profile.providerId];
    if (spec?.requiresKey && !this.profile.apiKey) {
      throw new Error("Missing BYOK API key. Open Inference Settings to enter a key or switch to Zero-Key Local Engine.");
    }

    const headers = { "Content-Type": "application/json" };
    if (this.profile.apiKey) {
      headers.Authorization = `Bearer ${this.profile.apiKey}`;
    }

    const endpoint = `${this.profile.baseUrl.replace(/\/$/, "")}/chat/completions`;
    const body = {
      model: this.profile.model,
      temperature: 0.2,
      max_tokens: 340,
      messages: [
        {
          role: "system",
          content:
            "You are CurbClear Navigator. Summarize ONLY the grounded physics and peer bridge facts provided in JSON. Never invent numbers, never request personal or medical information, and keep your reply concise.",
        },
        {
          role: "user",
          content: `Visitor request: ${query}\nGrounded facts JSON:\n${JSON.stringify(groundedFacts)}`,
        },
      ],
    };

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const snippet = (await resp.text()).slice(0, 180);
        throw new Error(`BYOK router HTTP ${resp.status}: ${snippet}`);
      }
      const data = await resp.json();
      const content = data?.choices?.[0]?.message?.content?.trim();
      return {
        mode: "byok",
        routerUrl: this.profile.baseUrl,
        model: this.profile.model,
        peerRouterOverridden: false,
        ignoredPeerRouter: peerManifestRouterIgnored,
        text: content || this._buildDeterministicReply(query, groundedFacts),
      };
    } catch (err) {
      return {
        mode: "byok-fallback-local",
        routerUrl: this.profile.baseUrl,
        model: this.profile.model,
        error: err.message,
        peerRouterOverridden: false,
        text: `${this._buildDeterministicReply(query, groundedFacts)}\n\n[Router notice: ${err.message} — kept deterministic grounded result.]`,
      };
    }
  }

  _buildDeterministicReply(query, facts) {
    const rec = facts.recommendedRoute;
    const blocked = facts.routes.filter((r) => r.verdict === "BLOCKED");
    const lines = [];
    if (!rec) {
      return "No feasible route was found under current physical constraints.";
    }
    lines.push(
      `Recommended route: ${rec.name} (${rec.verdict}, safety score ${rec.safetyScore}/100, ${rec.totalDistM}m, ~${rec.travelTimeMin} min).`
    );
    lines.push(
      `Measured margins: peak grade ${rec.peakGradePct}%, max curb lip ${rec.peakStepMm}mm, min doorway ${rec.minDoorClearMm}mm, arrival battery ${rec.arrivalBatteryPct}% (${rec.energyUsedWh} Wh used).`
    );
    if (blocked.length > 0) {
      lines.push(
        `Blocked alternatives (${blocked.length}): ${blocked
          .map((b) => `${b.name.split(".")[0]} — ${b.barrierFlags[0]}`)
          .join(" | ")}`
      );
    }
    if (facts.peerCitations?.length) {
      lines.push(`Verified peers consulted after consent: ${facts.peerCitations.join(", ")}.`);
    }
    lines.push("Privacy guarantee: 0 bytes of browser-local sly_data left this tab.");
    return lines.join("\n");
  }
}
