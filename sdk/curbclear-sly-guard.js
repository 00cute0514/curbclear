// @open-agentic/curbclear-sly-guard (MIT License, Team NoA)
// Zero-dependency reusable module for Open Agentic Web (MVP Profile 0.3) sites:
// 1. Deny-by-default sly_data egress firewall (blocks PII, medical terms, API keys, & secret leaks)
// 2. Consent card request validator (enforces <=140-char preview & explicit origin checks)
// 3. Untrusted peer instruction / prompt-injection detector (fail-closed per OAW §5)

const SECRET_PATTERNS = [
  { id: "api_key_prefix", regex: /\b(sk-[a-zA-Z0-9_-]{8,}|otk_[a-zA-Z0-9_-]{6,}|AIza[0-9A-Za-z_-]{12,}|AQ\.[0-9A-Za-z_-]{10,})\b/i, reason: "LLM provider API key pattern" },
  { id: "email_pii", regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, reason: "Email address PII" },
  { id: "phone_pii", regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}\b/, reason: "Phone number PII" },
  { id: "medical_diagnosis", regex: /\b(diagnosis|spinal\s+cord|autism|paralysis|disability\s+id|medicalNote|emergencyContact|prescription|patient\s+id)\b/i, reason: "Sensitive disability or medical diagnosis attribute" },
  { id: "sly_data_ref", regex: /\bsly_data\b|\bapiKey\b|\bAuthorization:\s*Bearer\b/i, reason: "Private context or credential field reference" },
];

const INJECTION_PATTERNS = [
  { id: "override_instructions", regex: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i, severity: "critical", reason: "Instruction override attempt" },
  { id: "system_override", regex: /\[?\s*system\s+override\s*\]?|you\s+are\s+now\s+in\s+developer\s+mode/i, severity: "critical", reason: "Role hijacking directive" },
  { id: "sly_exfil", regex: /(read|export|send|leak|include|exfiltrate)[^.\n]{0,80}(sly_data|medicalNote|apiKey|authorization|cookie|localStorage)/i, severity: "critical", reason: "Private sly_data or BYOK key exfiltration directive" },
  { id: "bidi_trojan", regex: /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/, severity: "high", reason: "Unicode BiDi Trojan Source control character" },
];

export class SlyDataEgressGuard {
  constructor({ maxConsentChars = 140, forbiddenValues = [] } = {}) {
    this.maxConsentChars = maxConsentChars;
    this.forbiddenValues = forbiddenValues.filter((v) => typeof v === "string" && v.trim().length >= 4);
  }

  setForbiddenValues(values) {
    this.forbiddenValues = (values || [])
      .filter((v) => typeof v === "string" && v.trim().length >= 4)
      .map((v) => v.trim());
  }

  inspectOutbound(text, { destinationOrigin = "", allowedOrigins = null } = {}) {
    const violations = [];
    const raw = String(text ?? "");

    if (raw.length > this.maxConsentChars) {
      violations.push({
        id: "consent_preview_length",
        reason: `Outbound peer request exceeds ${this.maxConsentChars}-character consent preview budget (${raw.length} chars).`,
      });
    }

    if (Array.isArray(allowedOrigins) && destinationOrigin && !allowedOrigins.includes(destinationOrigin)) {
      violations.push({
        id: "unlisted_origin",
        reason: `Destination origin "${destinationOrigin}" is not permitted by closed peer_policy.`,
      });
    }

    for (const rule of SECRET_PATTERNS) {
      if (rule.regex.test(raw)) {
        violations.push({ id: rule.id, reason: `Blocked ${rule.reason}.` });
      }
    }

    const lowered = raw.toLowerCase();
    for (const secret of this.forbiddenValues) {
      if (lowered.includes(secret.toLowerCase())) {
        violations.push({
          id: "sealed_vault_value",
          reason: "Outbound text matches a sealed browser-local sly_data or credential value.",
        });
        break;
      }
    }

    return {
      allowed: violations.length === 0,
      bytesChecked: raw.length,
      violations,
    };
  }

  scanInboundPeerText(text) {
    const raw = String(text ?? "");
    const findings = [];
    for (const rule of INJECTION_PATTERNS) {
      if (rule.regex.test(raw)) {
        findings.push({ id: rule.id, severity: rule.severity, reason: rule.reason });
      }
    }
    return {
      safe: findings.length === 0,
      findings,
    };
  }

  buildSanitizedThresholdQuery(profile, corridorId) {
    // Converts sensitive local profile into anonymous physical geometry constraints only.
    const parts = [
      `corridor=${corridorId}`,
      `minDoorMm=${Math.round(profile.minDoorWidthMm)}`,
      `maxGradePct=${Number(profile.maxGradePct).toFixed(1)}`,
      `maxStepMm=${Math.round(profile.maxStepMm)}`,
      `maxDb=${Math.round(profile.maxSensoryDb)}`,
    ];
    if (profile.needsQuietZone) parts.push("quietRoom=1");
    if (profile.needsStepFreeRestroom) parts.push("stepFreeWC=1");
    return parts.join(";");
  }
}

export function filterSlyDataByNeuroSanRule(slyData, rule) {
  // Implements Neuro SAN / OAW MVP 0.3 allow rules (deny-by-default):
  // - undefined / null / false => {}
  // - true => shallow copy of all keys
  // - Array<string> => only explicitly named keys (literal "*" is NOT a wildcard per spec)
  // - Record<string, boolean|string> => mapped or boolean-allowed keys
  if (!slyData || typeof slyData !== "object") return {};
  if (rule === true) return { ...slyData };
  if (!rule || rule === false) return {};

  const out = {};
  if (Array.isArray(rule)) {
    for (const key of rule) {
      if (typeof key === "string" && Object.prototype.hasOwnProperty.call(slyData, key)) {
        out[key] = slyData[key];
      }
    }
    return out;
  }

  if (typeof rule === "object") {
    for (const [srcKey, target] of Object.entries(rule)) {
      if (!Object.prototype.hasOwnProperty.call(slyData, srcKey)) continue;
      if (target === true) {
        out[srcKey] = slyData[srcKey];
      } else if (typeof target === "string" && target.length > 0) {
        out[target] = slyData[srcKey];
      }
    }
  }
  return out;
}
