import { serveActionBridge } from "./action-transport.js";

serveActionBridge().catch((error) => {
  if (typeof document !== "undefined" && document.body) {
    document.body.textContent = `Action bridge error: ${error.message}`;
  }
});
