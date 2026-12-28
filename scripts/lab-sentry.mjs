// Lab only: answers like Sentry's upload API, as slowly as DELAY says, and logs what arrives. FAIL=1 refuses uploads.
import http from "node:http"; import fs from "node:fs"; const seen = new Set(), delay = Number(process.env.DELAY ?? 450), t0 = Date.now();
http.createServer((q, r) => { const parts = []; q.on("data", (d) => parts.push(d)); q.on("end", () => setTimeout(() => { const body = Buffer.concat(parts); const path = q.url.split("?")[0];
  
  const j = (o, code = 200) => { r.statusCode = code; r.setHeader("content-type", "application/json"); r.end(JSON.stringify(o)); };
  if (process.env.FAIL && path.includes("chunk-upload")) return j({ detail: "lab says no" }, 500);
  if (path.includes("chunk-upload") && q.method === "GET") return j({ url: "http://127.0.0.1:9100/api/0/organizations/zoonk/chunk-upload/", chunkSize: 8388608, chunksPerRequest: 64, maxFileSize: 2147483648, maxRequestSize: 33554432, concurrency: 8, hashAlgorithm: "sha1", compression: ["gzip"], accept: ["debug_files", "release_files", "sources", "artifact_bundles", "artifact_bundles_v2"] });
  if (path.includes("assemble")) { const b = JSON.parse(body.toString() || "{}"); const first = !seen.has(b.checksum); seen.add(b.checksum); return j(first ? { state: "not_found", missingChunks: b.chunks ?? [], detail: null } : { state: "ok", missingChunks: [], detail: null }); }
  if (path.includes("/releases/")) return j({ version: "lab", projects: [{ slug: "zoonk" }], dateCreated: new Date().toISOString() });
  if (path.includes("/projects/")) return j({ id: "1", slug: "zoonk", organization: { id: "1", slug: "zoonk" } });
  if (path.includes("/organizations/")) return j({ id: "1", slug: "zoonk", links: { organizationUrl: "http://127.0.0.1:9100", regionUrl: "http://127.0.0.1:9100" } });
  j({}); }, delay)); }).listen(9100);
