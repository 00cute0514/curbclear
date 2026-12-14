"""Real headless Chromium E2E test suite & 1920x1080 gallery screenshot capture for CurbClear.

Verifies:
  1. Zero console errors, zero uncaught page errors, zero HTTP 404/5xx responses.
  2. Real Web Worker SHA-384 SRI verification badge rendered live in Chromium.
  3. Consent Card -> Approve -> Real hidden iframe nsdeploy-actions-v1 MessageChannel calls
     to both peer sites (`venue_access_desk`, `transit_lift_desk`).
  4. Lift Outage event injection -> adaptive re-plan onto lift-free Route C.
  5. Rogue Peer Prompt-Injection 3-layer fail-closed block.
  6. Runtime-owned Confirmation Dialog -> Web Crypto ECDSA P-256 + SHA-256 Receipt signing
     -> 1-byte tamper detection -> restore.
  7. §6 7-Check Conformance Lab (7/7 PASSED inside live browser).
  8. Responsive layout check at both 1920x1080 and 1280x800 (no horizontal overflow, no clipped nav).
  9. Captures 6 crisp 1920x1080 PNG gallery shots + 3:2 thumbnail (1500x1000) into 제출/gallery/.
"""

import json
import os
import pathlib
import subprocess
import sys
import time
from PIL import Image
from playwright.sync_api import sync_playwright

APP_DIR = pathlib.Path(r"A:\1\공모전_2026하반기\Cognizant_Open_Agentic_Web\app")
GALLERY_DIR = pathlib.Path(r"A:\1\공모전_2026하반기\Cognizant_Open_Agentic_Web\제출\gallery")
QC_DIR = pathlib.Path(r"A:\1\공모전_2026하반기\Cognizant_Open_Agentic_Web\제출\qc")
GALLERY_DIR.mkdir(parents=True, exist_ok=True)
QC_DIR.mkdir(parents=True, exist_ok=True)

PORT = 8095
BASE_URL = f"http://127.0.0.1:{PORT}/"


def wait_for_server(url, timeout=10.0):
    import urllib.request
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=1) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.2)
    raise RuntimeError(f"Server did not become ready at {url}")


def main():
    srv = subprocess.Popen(
        ["node", "scripts/serve-static.mjs", "--port", str(PORT), "--dir", "dist"],
        cwd=str(APP_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    console_errors = []
    page_errors = []
    failed_requests = []
    metrics = {}

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            page = context.new_page()

            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on(
                "response",
                lambda res: failed_requests.append(f"{res.status} {res.url}") if res.status >= 400 else None,
            )

            # 1. Load live dist/ bundle in Chromium
            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_function("document.getElementById('workerSriBadge').textContent.includes('VERIFIED')", timeout=10000)
            page.wait_for_timeout(400)

            # Verify layout has no horizontal overflow at 1920x1080
            overflow_1920 = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
            metrics["overflow_1920x1080"] = overflow_1920
            assert not overflow_1920, "Horizontal overflow detected at 1920x1080"

            # Shot 1: Overview Workbench (SF Corridor, Zero-Key Local Physics + SRI Verified)
            page.screenshot(path=str(GALLERY_DIR / "01_workbench_overview.png"), full_page=False)

            # 2. Trigger Multi-Agent Peer Audit -> Inspect Consent Card (Shot 2) -> Approve Both Peers!
            page.click("#btnRunAudit")
            page.wait_for_selector("#consentDialog[open]", timeout=8000)
            page.wait_for_timeout(250)
            preview_text = page.locator("#cdPreview").inner_text()
            assert "corridor=sf_civic_soma" in preview_text
            assert "Spinal cord" not in preview_text, "Private sly_data leaked into consent card!"
            assert len(preview_text) <= 140
            metrics["consent_preview_len"] = len(preview_text)

            # Shot 2: Peer Consent Card with <=140-char preview & sly_data withheld proof
            page.screenshot(path=str(GALLERY_DIR / "02_peer_consent_card.png"), full_page=False)

            # Approve Venue Peer
            page.click("#cdApprove")
            # Second Consent Card for Transit Lift Desk Peer
            page.wait_for_selector("#consentDialog[open]", timeout=8000)
            page.wait_for_timeout(200)
            page.click("#cdApprove")

            # Wait for both hidden iframe MessageChannel bridges to verify!
            page.wait_for_function(
                "document.getElementById('peerVenueBadge').textContent === 'VERIFIED' && "
                "document.getElementById('peerTransitBadge').textContent === 'VERIFIED'",
                timeout=12000,
            )
            page.wait_for_timeout(300)
            metrics["peer_venue_status"] = page.locator("#peerVenueBadge").inner_text()
            metrics["peer_transit_status"] = page.locator("#peerTransitBadge").inner_text()

            # 3. Inject Lift Outage -> Verify adaptive re-plan onto Route C + Test Rogue Peer 3-layer block
            page.click("#btnLiftOutage")
            page.wait_for_function(
                "document.getElementById('kpiRouteName').textContent.includes('Calm Garden Bypass')",
                timeout=8000,
            )
            page.click("#btnRoguePeer")
            page.wait_for_selector(".rogue-alert", timeout=5000)
            page.wait_for_timeout(300)
            metrics["outage_replanned_route"] = page.locator("#kpiRouteName").inner_text()
            metrics["rogue_alert_present"] = page.locator(".rogue-alert").count() == 1

            # Shot 3: Adaptive Lift-Outage Re-plan + Rogue Peer Fail-Closed Block + Live Protocol Trace
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            page.screenshot(path=str(GALLERY_DIR / "03_outage_replan_and_rogue_guard.png"), full_page=False)

            # 4. Seal Mobility Pass (Runtime-Owned Confirmation Dialog -> ECDSA P-256 Receipt -> 1-Byte Tamper Test)
            page.click("#btnSealPass")
            page.wait_for_selector("#confirmDialog[open]", timeout=6000)
            page.wait_for_timeout(200)
            page.click("#cfConfirm")
            page.wait_for_function("document.getElementById('receiptCount').textContent === '1'", timeout=8000)
            page.wait_for_timeout(250)

            # Verify valid first, then click 1-byte tamper test!
            assert "ECDSA VALID" in page.locator("#receiptsMount").inner_text()
            page.locator("#receiptsMount button", has_text="Simulate 1-Byte Tamper").click()
            page.wait_for_timeout(250)
            receipt_text_tampered = page.locator("#receiptsMount").inner_text()
            assert "TAMPER DETECTED" in receipt_text_tampered
            metrics["tamper_detection_verified"] = True

            # Shot 4: Cryptographic ECDSA P-256 + SHA-256 Receipt & 1-Byte Tamper Detection (Seoul Corridor switch too!)
            page.select_option("#corridorSelect", "seoul_gwanghwamun")
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(450)
            page.screenshot(path=str(GALLERY_DIR / "04_seoul_corridor_and_receipt_tamper.png"), full_page=False)

            # Restore byte so receipt is clean again
            page.locator("#receiptsMount button", has_text="Restore Original Byte").click()
            page.wait_for_timeout(200)

            # 5. Artifacts & Community Reusable <curbclear-badge> Web Component tab (Shot 5)
            page.click('.tab-btn[data-tab="artifacts"]')
            page.wait_for_timeout(300)
            badge_shadow_text = page.evaluate(
                "document.getElementById('liveBadgeDemo').shadowRoot.textContent"
            )
            assert "OAW 0.3" in badge_shadow_text
            metrics["web_component_rendered"] = True
            page.screenshot(path=str(GALLERY_DIR / "05_artifacts_and_community_sdk.png"), full_page=False)

            # 6. §6 7-Check Conformance Lab inside live browser (Shot 6)
            page.click("#btnConformanceLab")
            page.wait_for_selector("#labDialog[open]", timeout=5000)
            page.click("#labRun")
            page.wait_for_function(
                "document.getElementById('labSummaryBadge').textContent === '7/7 PASSED'",
                timeout=15000,
            )
            page.wait_for_timeout(300)
            metrics["section6_lab_badge"] = page.locator("#labSummaryBadge").inner_text()
            page.screenshot(path=str(GALLERY_DIR / "06_section6_conformance_lab.png"), full_page=False)
            page.click("#labClose")

            # 7. Check responsive 1280x800 viewport (zero horizontal overflow)
            page.set_viewport_size({"width": 1280, "height": 800})
            page.click('.tab-btn[data-tab="trace"]')
            page.select_option("#corridorSelect", "sf_civic_soma")
            page.wait_for_timeout(400)
            overflow_1280 = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
            metrics["overflow_1280x800"] = overflow_1280
            assert not overflow_1280, "Horizontal overflow detected at 1280x800"
            page.screenshot(path=str(QC_DIR / "responsive_1280x800.png"), full_page=False)

            browser.close()

        # Generate crisp 3:2 Devpost thumbnail (1500x1000) from 01_workbench_overview.png
        img = Image.open(GALLERY_DIR / "01_workbench_overview.png")
        w, h = img.size  # 1920x1080 -> crop centered 1620x1080 (3:2) then resize 1500x1000
        target_w = int(h * 1.5)
        left = (w - target_w) // 2
        thumb = img.crop((left, 0, left + target_w, h)).resize((1500, 1000), Image.Resampling.LANCZOS)
        thumb.save(GALLERY_DIR / "thumbnail_3x2.png", format="PNG")

        metrics["console_errors"] = console_errors
        metrics["page_errors"] = page_errors
        metrics["failed_requests"] = failed_requests
        assert len(console_errors) == 0, f"Console errors: {console_errors}"
        assert len(page_errors) == 0, f"Page errors: {page_errors}"
        assert len(failed_requests) == 0, f"Failed requests: {failed_requests}"

        print("E2E_PASS:", json.dumps(metrics, indent=2))
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=4)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    main()
