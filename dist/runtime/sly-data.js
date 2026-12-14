// Browser-local deny-by-default sly_data vault (OAW MVP Profile 0.3 §1.2, §2.1, §5).
import { filterSlyDataByNeuroSanRule } from "../sdk/curbclear-sly-guard.js";

export class SlyDataVault {
  constructor(initialData = {}) {
    this._store = { ...initialData };
    this.auditLog = [];
    this.leakedBytes = 0;
  }

  set(key, value) {
    if (value === null || value === undefined) return;
    this._store[key] = value;
  }

  update(patch) {
    if (!patch || typeof patch !== "object") return;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== null && v !== undefined) {
        this._store[k] = v;
      }
    }
  }

  snapshot() {
    return structuredClone(this._store);
  }

  keys() {
    return Object.keys(this._store);
  }

  extractSecretStrings() {
    const secrets = [];
    const walk = (val) => {
      if (typeof val === "string" && val.trim().length >= 5) {
        secrets.push(val.trim());
      } else if (val && typeof val === "object") {
        for (const v of Object.values(val)) walk(v);
      }
    };
    if (this._store.privateFields) walk(this._store.privateFields);
    if (this._store.medicalNote) walk(this._store.medicalNote);
    if (this._store.emergencyContact) walk(this._store.emergencyContact);
    if (this._store.deviceLabel) walk(this._store.deviceLabel);
    return secrets;
  }

  filterForDownstream(callerAgent, peerNetworkName) {
    // Neuro SAN rule: allow.to_downstream.sly_data or allow.sly_data (deny-by-default!)
    const rule =
      callerAgent?.allow?.to_downstream?.sly_data ??
      callerAgent?.allow?.sly_data ??
      false;
    const forwarded = filterSlyDataByNeuroSanRule(this._store, rule);
    const blockedKeys = Object.keys(this._store).filter(
      (k) => !Object.prototype.hasOwnProperty.call(forwarded, k)
    );
    const entry = {
      timestamp: new Date().toISOString(),
      direction: "to_downstream",
      target: peerNetworkName,
      forwardedKeys: Object.keys(forwarded),
      blockedKeys,
      ruleApplied: rule,
    };
    this.auditLog.push(entry);
    return { forwarded, blockedKeys, entry };
  }

  mergeFromAction(actionDef, returnedSlyData) {
    if (!returnedSlyData || typeof returnedSlyData !== "object") return [];
    const allowedWrites = Array.isArray(actionDef?.slyData?.writes)
      ? actionDef.slyData.writes
      : [];
    const written = [];
    for (const key of allowedWrites) {
      if (Object.prototype.hasOwnProperty.call(returnedSlyData, key) && returnedSlyData[key] !== null) {
        this._store[key] = returnedSlyData[key];
        written.push(key);
      }
    }
    return written;
  }

  readForAction(actionDef) {
    const allowedReads = Array.isArray(actionDef?.slyData?.reads)
      ? actionDef.slyData.reads
      : [];
    return filterSlyDataByNeuroSanRule(this._store, allowedReads);
  }
}
