# CurbClear — Open Agentic Web Urban Accessibility Workbench

- **Live Open Agentic Website:** https://00cute0514.github.io/curbclear/
- **Public Neuro SAN Network JSON:** https://00cute0514.github.io/curbclear/curbclear_navigator.network.json
- **Public Agent Manifest:** https://00cute0514.github.io/curbclear/agent-manifest.json
- **Demo Video (< 2 min):** https://youtu.be/NYezhv8XfgI

**CurbClear** is a browser-native multi-agent urban accessibility and step-free route co-planner conforming to the **Open Agentic Web MVP Profile 0.3** specification (`cognizant-ai-labs/agentic-web`).

## Run a route audit

Paste an Otari, OpenRouter or OpenAI key in the header and choose **Use key**. Open **Model settings** to change the model, select local Ollama or return to the local demo. The tab sends chat text, route results and public tool data directly to that provider. Reload the page to forget the key. Keep private details out of chat.

Without a key, the default `browser://mock` router runs a scripted turn in the browser. It uses the published navigator instructions and site tools with the same route solver. It makes no external model request. Each peer lookup requires consent. You can decline, and signing a pass requires separate confirmation.

## Problem & Why Open Agentic Web

Standard navigation apps reduce accessibility to a single wheelchair checkbox while requiring riders to upload sensitive disability and assistive-device details to centralized servers. CurbClear keeps all mobility profile data (chair width, maximum ramp slope, battery state of charge, curb lip limit, sensory noise ceiling, and personal notes) strictly inside browser-local `sly_data` (deny-by-default). Independent civic venues and transit operators publish static JSON agent networks and `nsdeploy-actions-v1` Action Bridges on their own websites—zero central broker, zero publisher LLM bill.

## Architecture (4 Internal Agents + 2 Independent Peer Sites)

1. **`curbclear_navigator`** (front agent): Coordinates user requests, corridor state reads, internal delegation, and inference routing (`Zero-Key Local Engine` by default or visitor BYOK via Mozilla Otari, OpenRouter, OpenAI, or local Ollama).
2. **`barrier_auditor`**: Checks ADA 2010 (§403/§404/§405), ISO 21542:2021, and Korea BF clearances, and queries the independent **`venue_access_desk`** peer after an explicit `<=140`-character Consent Card carrying only anonymous physical numbers.
3. **`energy_budgeter`**: Queries the independent **`transit_lift_desk`** peer over a hidden iframe `MessageChannel` (`nsdeploy-actions-v1`), handles live elevator outage re-planning, and executes deterministic rolling-resistance + ramp-climb physics and Pareto ranking inside an **SHA-384 SRI-verified isolated Web Worker** (`runtime/physics-worker.js`).
4. **`evidence_sealer`**: Seals verified routes via `website_seal_mobility_pass` (`effect: "irreversible"`) behind a runtime-owned Confirmation Dialog with optimistic version locking (`expectedVersion`), issuing Web Crypto **ECDSA P-256 + SHA-256 hash-chained receipts** with live 1-byte tamper detection.

## Public Open Agentic Web Artifacts

| Artifact | Purpose |
| :--- | :--- |
| `agent-manifest.json` | OAW MVP 0.3 manifest (`curbclear_navigator`, `closed` peer policy, SRI worker digest, BYOK router) |
| `curbclear_navigator.network.json` & `.hocon` | Resolved Neuro SAN JSON network & canonical HOCON source |
| `links.json` | Publisher default peer bindings (`venue_access_desk`, `transit_lift_desk`) |
| `agent-mcp.json`, `.well-known/nsdeploy*.json`, `.well-known/agent-card.json` | Discovery & optional A2A Agent Card metadata |
| `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `bridge/bridge-actions.js` | Public read-only `nsdeploy-actions-v1` bridge (`callerOrigins: ["*"]`) |
| `peers/venue-desk/` & `peers/transit-desk/` | Self-contained independent peer sites (work co-hosted or on separate origins) |
| `_headers` & `.nojekyll` | Static hosting CORS (`Access-Control-Allow-Origin: *`), bridge framing, and GitHub Pages dot-folder support |

## Reusable Community Building Blocks (`sdk/`, MIT License)

- **`sdk/curbclear-sly-guard.js`**: Zero-dependency `SlyDataEgressGuard` + `filterSlyDataByNeuroSanRule` blocking medical PII, BYOK keys, `>140`-char consent previews, and inbound prompt-injection overrides.
- **`sdk/curbclear-access-bridge.js`**: `createVenueAccessBridge()` lets any venue website expose verified physical measurements over an OAW `nsdeploy-actions-v1` bridge in 15 lines.
- **`sdk/curbclear-badge.js`**: Drop-in Shadow DOM `<curbclear-badge>` Web Component displaying audited doorway, grade, restroom turning circle, and ambient dB metrics linked to the site's `agent-manifest.json`.

## Local Quickstart & Verification

Requires Node.js 22+ (zero npm dependencies).

```bash
# Refresh SHA-384 worker SRI digest and build static GitHub Pages bundle in dist/
npm run build

# Run unit tests + 3-origin CORS/framing/§6 conformance integration suite
npm test

# Serve locally (single origin on :8080)
npm run serve

# Or serve across 3 separate local origins (:8080 main, :8081 venue-desk, :8082 transit-desk)
npm run serve:multi

# Run live headless Chromium E2E test suite (requires Python Playwright)
python tests/e2e_browser.py
```

## License

MIT License — Team NoA (2026). Bundled typography (`fonts/`) uses IBM Plex Sans and IBM Plex Mono under SIL Open Font License 1.1 (`fonts/IBM-Plex-OFL-1.1.txt`).
