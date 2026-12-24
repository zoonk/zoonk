// @ts-nocheck
/** Temporary: the same 61 reads of a typical page through one database library, timed inside a real server. */
export const PAGE = { activeBlock: 12, courseOutline: 1, goalsOfLearner: 4, openGoals: 4, planByGoal: 6, planItems: 3, skillsByIds: 6, usageSum: 14, userById: 6, visibleMistakes: 5 };
const instance = Math.random().toString(36).slice(2, 8);
let calls = 0;
const order = Object.entries(PAGE).flatMap(([k, n]) => Array.from({ length: n }, () => k));
let seed = 7;
order.sort(() => ((seed = (seed * 16807) % 2147483647) % 2 ? 1 : -1));
async function once(reads, input) {
  for (let x = 0; x < order.length; x += 8) await Promise.all(order.slice(x, x + 8).map((k) => reads[k](input)));
}
const norm = (v) => v instanceof Date ? v.toISOString() : typeof v === "bigint" ? String(v) : Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v;
export async function timed(load, request) {
  const url = new URL(request.url); const input = JSON.parse(url.searchParams.get("i")); const n = Number(url.searchParams.get("n") ?? 0); const hold = Number(url.searchParams.get("hold") ?? 0);
  const nth = ++calls; const uptimeMs = process.uptime() * 1000; const cpu = process.cpuUsage(); const t0 = performance.now();
  const reads = await load(); const t1 = performance.now(); await once(reads, input); const t2 = performance.now(); const used = process.cpuUsage(cpu);
  const warm = []; const cw = process.cpuUsage(); for (let i = 0; i < n; i++) { const s = performance.now(); await once(reads, input); warm.push(performance.now() - s); } const uw = process.cpuUsage(cw); warm.sort((a, b) => a - b);
  let hash; if (url.searchParams.has("check")) { const out = {}; for (const k of Object.keys(PAGE)) out[k] = norm(await reads[k](input)); const { createHash } = await import("node:crypto"); hash = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 8)])); }
  if (hold) { const until = performance.now() + hold; while (performance.now() < until); }
  const ms = (v) => Math.round(v * 10) / 10;
  return Response.json({ cpuMs: ms((used.user + used.system) / 1000), hash, instance, loadMs: ms(t1 - t0), nth, readsMs: ms(t2 - t1), rssMb: Math.round(process.memoryUsage().rss / 1e6), totalMs: ms(t2 - t0), uptimeMs: ms(uptimeMs), warmCpuMs: n ? ms((uw.user + uw.system) / 1000 / n) : undefined, warmMs: n ? ms(warm[Math.floor(n / 2)]) : undefined }, { headers: { "cache-control": "no-store" } });
}
