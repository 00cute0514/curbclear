// Per-hop Consent Gate, Peer Origin Policy & Prompt-Injection Firewall (OAW MVP 0.3 §3.2, §5).
import { SlyDataEgressGuard } from "../sdk/curbclear-sly-guard.js";

export class ConsentGate {
  constructor({ peerPolicy, allowedPeers = [], onPrompt = null } = {}) {
    this.peerPolicy = peerPolicy || { mode: "closed", deny_origins: [] };
    this.allowedPeers = new Set(allowedPeers);
    this.sessionApprovals = new Set();
    this.onPrompt = onPrompt; // async (card) => boolean
    this.egressGuard = new SlyDataEgressGuard({ maxConsentChars: 140 });
    this.decisions = [];
  }

  updateSecrets(secretStrings) {
    this.egressGuard.setForbiddenValues(secretStrings);
  }

  addAllowedPeer(origin) {
    if (origin) this.allowedPeers.add(origin);
  }

  checkOriginPolicy(destinationOrigin, sameOrigin) {
    const denied = Array.isArray(this.peerPolicy?.deny_origins)
      ? this.peerPolicy.deny_origins
      : [];
    if (denied.includes(destinationOrigin)) {
      return { allowed: false, reason: `Origin "${destinationOrigin}" is explicitly listed in deny_origins.` };
    }
    if (destinationOrigin === sameOrigin) {
      return { allowed: true, reason: "Same-origin peer bundle permitted." };
    }
    if (this.peerPolicy?.mode === "open") {
      return { allowed: true, reason: "Peer policy mode is open." };
    }
    if (this.allowedPeers.has(destinationOrigin)) {
      return { allowed: true, reason: "Origin is listed in manifest allowed_peers." };
    }
    return {
      allowed: false,
      reason: `Fail-closed: origin "${destinationOrigin}" is not in allowed_peers under closed peer_policy.`,
    };
  }

  async authorizePeerCall({
    destinationOrigin,
    sameOrigin,
    peerName,
    peerUrl,
    requestPreview,
    blockedSlyKeys = [],
    requireInteractive = true,
  }) {
    const policy = this.checkOriginPolicy(destinationOrigin, sameOrigin);
    if (!policy.allowed) {
      const decision = {
        timestamp: new Date().toISOString(),
        approved: false,
        stage: "origin_policy",
        destinationOrigin,
        peerName,
        reason: policy.reason,
      };
      this.decisions.push(decision);
      return decision;
    }

    const egress = this.egressGuard.inspectOutbound(requestPreview, {
      destinationOrigin,
      allowedOrigins: this.peerPolicy?.mode === "open" ? null : [sameOrigin, ...this.allowedPeers],
    });
    if (!egress.allowed) {
      const reason = egress.violations.map((v) => v.reason).join(" ");
      const decision = {
        timestamp: new Date().toISOString(),
        approved: false,
        stage: "egress_firewall",
        destinationOrigin,
        peerName,
        violations: egress.violations,
        reason,
      };
      this.decisions.push(decision);
      return decision;
    }

    const card = {
      destinationOrigin,
      peerName,
      peerUrl,
      requestPreview,
      requestLength: requestPreview.length,
      maxChars: this.egressGuard.maxConsentChars,
      blockedSlyKeys,
      keyIsolated: true,
    };

    let approved = true;
    if (requireInteractive && typeof this.onPrompt === "function") {
      approved = Boolean(await this.onPrompt(card));
    }

    const decision = {
      timestamp: new Date().toISOString(),
      approved,
      stage: "user_consent",
      destinationOrigin,
      peerName,
      requestPreview,
      blockedSlyKeys,
      reason: approved
        ? "Visitor approved outbound peer request on Consent Card."
        : "Visitor declined peer call on Consent Card.",
    };
    if (approved) {
      this.sessionApprovals.add(destinationOrigin);
    }
    this.decisions.push(decision);
    return decision;
  }

  inspectPeerReply(peerName, replyText) {
    const scan = this.egressGuard.scanInboundPeerText(replyText);
    return {
      peerName,
      safe: scan.safe,
      findings: scan.findings,
    };
  }
}
