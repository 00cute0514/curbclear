// Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Mobility Pass Receipt Signer
// Works identically in browsers and Node.js 22+ via globalThis.crypto.subtle.

const encoder = new TextEncoder();

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export function bytesToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoder.encode(text));
  return bytesToHex(digest);
}

export async function sha384Sri(textOrBytes) {
  const data = typeof textOrBytes === "string" ? encoder.encode(textOrBytes) : textOrBytes;
  const digest = await globalThis.crypto.subtle.digest("SHA-384", data);
  return `sha384-${bytesToBase64(digest)}`;
}

export class ReceiptLedger {
  constructor() {
    this.keyPair = null;
    this.publicJwk = null;
    this.receipts = [];
  }

  async ensureKeyPair() {
    if (this.keyPair) return;
    this.keyPair = await globalThis.crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    this.publicJwk = await globalThis.crypto.subtle.exportKey("jwk", this.keyPair.publicKey);
  }

  async sealReceipt({ action, origin, payload, peerOrigins = [], slyDataLeakedBytes = 0 }) {
    await this.ensureKeyPair();
    const prevHash = this.receipts.length
      ? this.receipts[this.receipts.length - 1].chainHash
      : "0".repeat(64);

    const recordBody = {
      receiptVersion: "curbclear-receipt/v1",
      index: this.receipts.length + 1,
      issuedAt: new Date().toISOString(),
      action,
      origin,
      peerOrigins,
      slyDataLeakedBytes,
      prevHash,
      payload,
    };

    const canonical = canonicalJson(recordBody);
    const chainHash = await sha256Hex(`${prevHash}|${canonical}`);
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      this.keyPair.privateKey,
      encoder.encode(`${chainHash}|${canonical}`)
    );

    const receipt = {
      ...recordBody,
      chainHash,
      signatureAlg: "ECDSA-P256-SHA256",
      signatureB64: bytesToBase64(sigBuf),
      publicKeyJwk: this.publicJwk,
    };
    this.receipts.push(receipt);
    return receipt;
  }

  static async verifyReceipt(receipt, expectedPrevHash = null) {
    try {
      const {
        chainHash,
        signatureAlg,
        signatureB64,
        publicKeyJwk,
        ...recordBody
      } = receipt;

      if (expectedPrevHash !== null && recordBody.prevHash !== expectedPrevHash) {
        return { valid: false, reason: "Hash chain discontinuity (prevHash mismatch)." };
      }

      const canonical = canonicalJson(recordBody);
      const recomputedHash = await sha256Hex(`${recordBody.prevHash}|${canonical}`);
      if (recomputedHash !== chainHash) {
        return {
          valid: false,
          reason: `SHA-256 digest mismatch: expected ${chainHash.slice(0, 14)}..., computed ${recomputedHash.slice(0, 14)}... (1-byte tamper detected).`,
        };
      }

      const pubKey = await globalThis.crypto.subtle.importKey(
        "jwk",
        publicKeyJwk,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const okSig = await globalThis.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        base64ToBytes(signatureB64),
        encoder.encode(`${chainHash}|${canonical}`)
      );
      if (!okSig) {
        return { valid: false, reason: "ECDSA P-256 signature verification failed." };
      }
      return { valid: true, reason: `Verified ${signatureAlg} + SHA-256 chain hash.` };
    } catch (err) {
      return { valid: false, reason: `Verification error: ${err.message}` };
    }
  }
}
