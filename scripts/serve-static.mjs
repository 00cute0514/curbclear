#!/usr/bin/env node
// CORS-enabled static server for CurbClear (single-origin or 3-origin local mode).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

export function createStaticServer(dir, { host = "127.0.0.1", port = 8080 } = {}) {
  const baseDir = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", `http://${host}:${port}`);
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath.endsWith("/")) relPath += "index.html";
    const filePath = path.resolve(baseDir, `.${relPath}`);

    if (!filePath.startsWith(baseDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Cache-Control": "no-cache",
    };

    // Allow hidden-iframe framing for bridge pages per OAW §3.2 / check_partner.mjs
    if (relPath.includes("/bridge/")) {
      headers["Content-Security-Policy"] = "frame-ancestors *";
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204, headers);
      res.end();
      return;
    }

    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      resolve({
        server,
        host,
        port: addr.port,
        origin: `http://${host}:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const multi = args.includes("--multi-origin");
  const portIdx = args.indexOf("--port");
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) : 8080;
  const dirIdx = args.indexOf("--dir");
  const serveDir = dirIdx >= 0 ? path.resolve(rootDir, args[dirIdx + 1]) : rootDir;

  if (multi) {
    const main = await createStaticServer(rootDir, { port: 8080 });
    const venue = await createStaticServer(path.join(rootDir, "peers", "venue-desk"), { port: 8081 });
    const transit = await createStaticServer(path.join(rootDir, "peers", "transit-desk"), { port: 8082 });
    console.log(`CurbClear main   : ${main.origin}/`);
    console.log(`Venue peer       : ${venue.origin}/venue_access_desk`);
    console.log(`Transit peer     : ${transit.origin}/transit_lift_desk`);
  } else {
    const s = await createStaticServer(serveDir, { port });
    console.log(`Serving ${serveDir} at ${s.origin}/`);
  }
}
