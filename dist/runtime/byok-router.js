// Pluggable Inference & BYOK Router (OAW MVP Profile 0.3 §4).

const STORAGE_KEY = "curbclear.byok.profile.v1";

export const INFERENCE_PROVIDERS = Object.freeze({
  zero_key: {
    id: "zero_key",
    label: "Zero-Key Local Engine (Default)",
    baseUrl: "browser://mock",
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
    baseUrl: "https://api.openai.com/v1",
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
    this.saveProfile({ providerId: "zero_key" });
  }

  saveProfile({ providerId, model = "", apiKey = "" }) {
    const key = apiKey.trim();
    let selected = providerId;
    if (key.startsWith("otk_")) selected = key.startsWith("otk_v1_eu_") ? "otari_eu" : "otari_us";
    else if (key.startsWith("sk-or-")) selected = "openrouter";
    else if (key.startsWith("sk-")) selected = "openai";

    const spec = INFERENCE_PROVIDERS[selected];
    if (!spec?.id || spec.requiresKey !== Boolean(key)) {
      throw new Error("Choose the provider that issued your key, or use Zero-Key without a key.");
    }
    const modelId = selected === providerId && model.trim() ? model.trim() : spec.defaultModel;
    if (!/^[\w./:@-]+$/.test(modelId) || (key && modelId.includes(key))) {
      throw new Error("Enter a valid model ID.");
    }
    this.profile = { providerId: selected, baseUrl: spec.baseUrl, model: modelId, apiKey: key };
    return this.getPublicStatus();
  }

  deleteProfile() {
    this.saveProfile({ providerId: "zero_key" });
    if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
    return this.getPublicStatus();
  }

  getActiveKeyForSecretGuard() {
    return this.profile.apiKey;
  }

  getPublicStatus() {
    const { providerId, baseUrl, model, apiKey } = this.profile;
    return {
      providerId, baseUrl, model,
      providerLabel: INFERENCE_PROVIDERS[providerId].label,
      hasKey: Boolean(apiKey),
      mode: providerId === "zero_key" ? "zero-key-local" : "byok",
    };
  }

  async chat({ messages, tools, groundedFacts, signal }) {
    const { baseUrl, model, apiKey } = this.profile;
    if (baseUrl === INFERENCE_PROVIDERS.zero_key.baseUrl) {
      const read = tools.find((tool) => tool.function.name === "website_get_corridor_state");
      const result = messages.find((message) => message.role === "tool");
      if (!result && read) {
        return { role: "assistant", content: null, tool_calls: [{
          id: "local_corridor", type: "function", function: { name: read.function.name, arguments: JSON.stringify({ corridorId: groundedFacts.corridorId }) },
        }] };
      }
      const corridor = result && JSON.parse(result.content).corridor;
      if (corridor?.id !== groundedFacts.corridorId) throw new Error("Missing corridor data.");
      return { role: "assistant", content: corridor.name + "\n" + this.localReply(groundedFacts) };
    }

    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST", headers, signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
      body: JSON.stringify({ model, messages, tools, tool_choice: "auto", stream: false }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    return data.choices[0].message;
  }

  localReply(facts) {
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
