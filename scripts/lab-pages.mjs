// Lab only: times every page Next.js writes. `patch <app>` before the build, `report` after it.
import fs from "node:fs"; import { createRequire } from "node:module"; const [, , what, app] = process.argv; const log = "/tmp/lab-pages.jsonl";
if (what === "patch") {
  const f = createRequire(fs.realpathSync(`apps/${app}/package.json`)).resolve("next/dist/export/worker.js"); const s = fs.readFileSync(f, "utf8"); const a = "async function exportPage(input) {"; if (s.split(a).length !== 2) throw new Error("export worker changed");
  const w = `async function exportPage(input) {\n const s = Date.now(), c = process.cpuUsage(); try { return await __exportPage(input); } finally { const u = process.cpuUsage(c); require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pid: process.pid, path: input.exportPath.path, page: input.exportPath.page, s, e: Date.now(), cpu: (u.user + u.system) / 1000 }) + '\\n'); }\n}\nasync function __exportPage(input) {`;
  fs.rmSync(f); fs.writeFileSync(f, s.replace(a, w)); console.log("LABPAGES patched");
} else if (fs.existsSync(log)) {
  const r = fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse); const t0 = Math.min(...r.map((x) => x.s)); const by = (k) => Map.groupBy(r, k);
  const end = (v) => Math.max(...v.map((x) => x.e)) - t0; const sec = (n) => (n / 1000).toFixed(1);
  for (const [pid, v] of [...by((x) => x.pid)].sort((p, q) => end(p[1]) - end(q[1]))) { const last = v.toSorted((p, q) => q.e - p.e)[0]; const g = Map.groupBy(v, (x) => x.page); const top = [...g].map(([k, w]) => [k, w.reduce((n, x) => n + x.e - x.s, 0) / 8]).sort((p, q) => q[1] - p[1]).slice(0, 3); console.log(`LABPAGES worker ${pid} ${v.length} pages, done at ${sec(end(v))} s, last ${last.path} | ${top.map(([k, n]) => `${k} ${sec(n)}`).join(", ")}`); }
  for (const x of r.toSorted((p, q) => q.e - q.s - (p.e - p.s)).slice(0, 22)) console.log(`LABPAGES slow ${sec(x.e - x.s)} s, from ${sec(x.s - t0)}, ${x.path}`);
}
