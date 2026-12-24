/* oxlint-disable */
// Times hard loads of several builds in turn, inside the page.
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { signIn } from "./sign-in.mts";
import { THROTTLING, VIEWPORTS } from "./viewports.mts";
import { getServiceUrl } from "../dev/config.mts";

const variants = process.env.VARIANTS!.split(" ").map((v) => { const [name, dir] = v.split("="); return { name: name!, dir: dir! }; });
const paths = process.env.PATHS!.split(" ");
const rounds = Number(process.env.ROUNDS ?? 20);
const cpu = Number(process.env.CPU ?? 1);
const viewport = (process.env.VIEWPORT ?? "phone") as "phone" | "laptop";
writeFileSync("/tmp/measure-shape.json", JSON.stringify({ db: Number(process.env.DB ?? 0), hold: Number(process.env.HOLD ?? 0) }));

const probe = () => {
  const w = window as any;
  const log: any = (w.__late = { arrived: [], frame: [], page: [], shifts: [], marked: null, hydrated: null, fcp: null, lcp: null });
  const seen = (n: Element | null) => !!n && !n.closest("[hidden]") && n.getClientRects().length > 0;
  const words = (list: Iterable<Element>) => { let c = 0; for (const n of list) if (seen(n)) c += ((n as HTMLElement).innerText ?? "").trim().length; return c; };
  const push = (list: any[], value: number) => { if (list.at(-1)?.[1] !== value) list.push([Math.round(performance.now()), value]); };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "first-contentful-paint") log.fcp = Math.round(e.startTime); }).observe({ type: "paint", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) log.lcp = Math.round(e.startTime); }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) log.shifts.push([Math.round(e.startTime), Math.round(e.value * 1e4) / 1e4, e.hadRecentInput, (e.sources ?? []).slice(0, 3).map((s: any) => (s.node?.dataset?.slot ?? s.node?.nodeName) + ":" + (s.node?.textContent ?? "").slice(0, 25))]); }).observe({ type: "layout-shift", buffered: true });
  let dirty = true;
  new MutationObserver((records) => {
    dirty = true;
    for (const r of records) for (const n of r.addedNodes) if (n instanceof HTMLElement && n.hidden && n.id.startsWith("S:")) log.arrived.push([Math.round(performance.now()), n.id, n.textContent!.length]);
  }).observe(document, { attributes: true, childList: true, subtree: true });
  const tick = () => {
    const main = document.querySelector("[data-slot=learn-shell-main]");
    if (main && log.hydrated === null && Object.keys(main).some((k) => k.startsWith("__reactFiber"))) log.hydrated = Math.round(performance.now());
    if (dirty && main) {
      dirty = false;
      if (log.marked === null && [...document.querySelectorAll("[aria-current=page]")].some(seen)) log.marked = Math.round(performance.now());
      push(log.page, words([main]));
      const inFrame = [...document.querySelectorAll("[data-slot=learn-frame-bar], [data-slot=sidebar]")];
      push(log.frame, words(inFrame));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const browser = await chromium.launch();
const targets = [];
for (const v of variants) {
  process.env.ZOONK_DEV_PROJECT = v.name;
  const baseUrl = getServiceUrl({ currentDirectory: v.dir, serviceName: "main" });
  const { storageState } = await signIn({ app: "main", baseUrl, checkout: v.dir, email: process.env.EMAIL! });
  targets.push({ ...v, baseUrl, storageState });
}
const loads: any[] = [];
async function load(t: (typeof targets)[number], path: string, shot?: string) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], storageState: t.storageState });
  const page = await context.newPage();
  await page.addInitScript(probe);
  if (cpu > 1) { const cdp = await context.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu }); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", THROTTLING.network); }
  await page.goto(t.baseUrl + path, { waitUntil: "load" });
  if (cpu > 1) await page.waitForFunction(() => (window as any).__late.hydrated !== null, undefined, { timeout: 12_000 }).catch(() => null);
  await page.waitForTimeout(700);
  const log = await page.evaluate(() => (window as any).__late);
  if (shot) await page.screenshot({ path: shot });
  await context.close();
  return log;
}
const last = (list: any[], share: number) => { const end = list.at(-1)?.[1] ?? 0; return list.find(([, v]) => v >= end * share)?.[0] ?? null; };
const out = process.env.OUT!;
for (const path of paths) for (const t of targets) for (let i = 0; i < 3; i++) await load(t, path, i === 2 ? `${out}/${t.name}${path.replaceAll("/", "-")}.png` : undefined);
for (let round = 0; round < rounds; round++) for (const path of paths) for (let i = 0; i < targets.length; i++) {
  const t = targets[(i + round) % targets.length]!;
  const log = await load(t, path);
  loads.push({ variant: t.name, path, round, ...log, pageAt: last(log.page, 0.9), frameAt: last(log.frame, 0.9), cls: log.shifts.reduce((s: number, x: any) => s + (x[2] ? 0 : x[1]), 0) });
}
await browser.close();
writeFileSync(`${out}/loads.json`, JSON.stringify(loads));
const med = (l: number[], q = 0.5) => { const s = l.filter((x) => x !== null).toSorted((a, b) => a - b); return s[Math.floor(s.length * q)] ?? null; };
const lines = [`db=${process.env.DB} hold=${process.env.HOLD} cpu=${cpu} ${viewport}`, "path | build | n | first paint | first part arrives | biggest part arrives | page p50 (p25-p75) | frame p50 (p25-p75) | page waits after arriving | place marked | hydrated | lcp | cls | parts"];
for (const path of paths) for (const t of targets) {
  const l = loads.filter((x) => x.variant === t.name && x.path === path); const f = (k: string) => l.map((x) => x[k]);
  const big = l.map((x) => x.arrived.toSorted((a: any, b: any) => b[2] - a[2])[0]?.[0] ?? null);
  lines.push([path, t.name, l.length, med(f("fcp")), med(l.map((x) => x.arrived[0]?.[0] ?? null)), med(big), `${med(f("pageAt"))} (${med(f("pageAt"), 0.25)}-${med(f("pageAt"), 0.75)})`, `${med(f("frameAt"))} (${med(f("frameAt"), 0.25)}-${med(f("frameAt"), 0.75)})`, med(l.map((x) => { const at = x.arrived.toSorted((a: any, b: any) => b[2] - a[2])[0]?.[0]; return at && x.pageAt ? x.pageAt - at : null; })), med(f("marked")), med(f("hydrated")), med(f("lcp")), med(f("cls")), med(l.map((x) => x.arrived.length))].join(" | "));
}
console.log(lines.join("\n"));
