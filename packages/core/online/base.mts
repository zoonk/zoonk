// The test version, its database and a browser that may open it. Nothing here prints: `pub` is the only way to the public log.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { type Browser, type BrowserContext, type Page, chromium } from "@playwright/test";
import { getTeamSlug, vercel } from "../../../scripts/deploy/api.mts";
import { requiredEnv } from "../../../scripts/deploy/config.mts";
import { getAppUrl } from "../../../scripts/deploy/deployment.mts";
import { findBranch, neon } from "../../../scripts/deploy/neon.mts";

export { assert, pause };
export const OUT = requiredEnv("ONLINE_OUT");
const PR = requiredEnv("PR_NUMBER");
const realStdout = process.stdout.write.bind(process.stdout);
const hidden: string[] = [];

/** The public log: a row's number, one of a few words and numbers. */
export const pub = (row: string, word: "ok" | "failed" | "stopped" | "ready", ...numbers: number[]) => {
  assert.ok(/^[a-z0-9]+$/u.test(row) && numbers.every(Number.isFinite));
  realStdout(`ROW ${row} ${word} ${numbers.join(" ")}\n`);
};
export function hide(value: string) {
  assert.ok(value && !/[\r\n]/u.test(value));
  hidden.push(value);
  realStdout(`::add-mask::${value}\n`);
}
export const clean = (text: string) => hidden.reduce((all, value) => all.replaceAll(value, "[hidden]"), text)
  .replaceAll(/ott=[^&"\s]+|token=[^&"\s]+/gu, "token=[hidden]");
export function note(...parts: unknown[]) {
  const line = parts.map((part) => (typeof part === "string" ? part : part instanceof Error ? `${part.stack}` : JSON.stringify(part, (_, v: unknown) => typeof v === "bigint" ? String(v) : v))).join(" ");
  appendFileSync(join(OUT, "log.txt"), `${new Date().toISOString().slice(11, 23)} ${clean(line)}\n`);
}
export const save = (name: string, words: string) => { mkdirSync(join(OUT, name, ".."), { recursive: true }); writeFileSync(join(OUT, name), clean(words)); };
/** What the table is made from. */
export function fact(row: string, words: string) { appendFileSync(join(OUT, "rows.txt"), clean(`${row}\t${words}\n`)); note("FACT", row, words); }
console.log = console.info = console.warn = console.error = note;

export type App = "teams" | "api" | "main";
export type Target = { app: App; base: string; dep: { createdAt: number; id: string; projectId: string; url: string }; token: string };
export type World = { api: Target; dbUrl: string; others?: Target[]; since: number; teams: Target };

export async function findTarget(app: App): Promise<Target> {
  const base = getAppUrl({ app, target: "preview", teamSlug: await getTeamSlug() });
  const dep = (await vercel({ path: `/v13/deployments/${new URL(base).host}` })) as any;
  // The test version and nothing else: this pull request, never production or staging.
  assert.equal(dep.meta.ciPreviewPr, PR);
  assert.equal(dep.meta.ciCommitSha, requiredEnv("ONLINE_SHA"));
  assert.equal(dep.readyState, "READY");
  assert.ok(!dep.target && !dep.customEnvironmentId && !dep.customEnvironment);
  assert.equal(dep.projectId, requiredEnv(`VERCEL_PROJECT_ID_${app.toUpperCase()}`));
  let token = "";
  // Vercel hands out only a few of these a minute, and each row's job asks for its own.
  for (let n = 0; !token; n += 1) {
    try { ({ token } = (await vercel({ body: {}, method: "POST", path: `/v1/projects/${dep.projectId}/token` })) as { token: string }); }
    catch (error) { if (n > 30 || !String(error).includes("429")) throw error; await pause(10_000 + Math.random() * 10_000); }
  }
  hide(token);
  return { app, base, dep, token };
}

async function findDatabase(): Promise<string> {
  const name = `preview/pr-${PR}`;
  const branch = await findBranch(name);
  assert.equal(branch?.name, name);
  const { databases } = (await neon({ path: `/branches/${branch!.id}/databases` })) as any;
  const mine = databases.filter((d: any) => !process.env.NEON_DATABASE || d.name === process.env.NEON_DATABASE);
  assert.equal(mine.length, 1);
  const cli = fileURLToPath(new URL("../../../node_modules/neon/", import.meta.url));
  const bin = join(cli, Object.values(createRequire(import.meta.url)(join(cli, "package.json")).bin as Record<string, string>)[0]!);
  const uri = (pooled: boolean) => {
    const url = new URL(execFileSync(process.execPath, [bin, "connection-string", branch!.id, "--project-id", requiredEnv("NEON_PROJECT_ID"), "--database-name", mine[0].name, "--role-name", process.env.NEON_ROLE || mine[0].owner_name, "--endpoint-type", "read_write", ...(pooled ? ["--pooled"] : [])], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim());
    hide(url.href); hide(url.password); if (decodeURIComponent(url.password) !== url.password) hide(decodeURIComponent(url.password));
    // The exact address the deploy gave the apps, since their secrets are made from it.
    url.search = "?sslmode=require";
    hide(url.href);
    return url;
  };
  const [pooled, direct] = [uri(true), uri(false)];
  const secret = (use: string) => { const made = createHmac("sha256", pooled.href).update(use).digest("hex"); hide(made); return made; };
  process.env.BETTER_AUTH_SECRET = secret("auth-secret");
  process.env.APP_FOLLOW_UP_SECRET = secret("app-follow-up-secret");
  pooled.searchParams.set("sslmode", "verify-full"); hide(pooled.href);
  process.env.DATABASE_URL = pooled.href;
  process.env.DATABASE_URL_UNPOOLED = direct.href;
  return pooled.href;
}

export async function openWorld(): Promise<World> {
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  const [teams, api, dbUrl] = await Promise.all([findTarget("teams"), findTarget("api"), findDatabase()]);
  Object.assign(process.env, { NEXT_PUBLIC_API_URL: api.base, NEXT_PUBLIC_APP_DOMAIN: new URL(teams.base).host, TEAMS_APP_URL: teams.base, VERCEL_ENV: "preview", VERCEL_URL: teams.dep.url });
  return { api, dbUrl, since: Date.now(), teams };
}

/** Each app has two addresses: the pull request's, and its deployment's own, which the API calls itself by. */
export const hostsOf = ({ base, dep }: Target) => [...new Set([base, `https://${dep.url}`])];
export const headersFor = (world: World, url: string): Record<string, string> => {
  const one = [world.teams, world.api, ...(world.others ?? [])].find((target) => hostsOf(target).includes(new URL(url).origin));
  return one ? { "x-vercel-trusted-oidc-idp-token": one.token } : {};
};

export const PHONE = { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } };
export const LAPTOP = { viewport: { height: 900, width: 1440 } };
export type Person = { context: BrowserContext; name: string; page: Page };
let browser: Browser | undefined;
export const openBrowser = async (args: string[] = []) => (browser ??= await chromium.launch({ args, ...(process.env.ONLINE_CHROME === "1" && { channel: "chromium" }), ...(process.env.ONLINE_CHROME === "window" && { channel: "chrome", headless: false }) }));
export const closeBrowser = async () => { await browser?.close(); browser = undefined; };

/** A certificate's photo is read by a model the moment it's up. Stopped here, so nothing is spent: its fields are typed by hand. */
const asksPaidRead = ({ postData, url }: { postData?: string; url: string }) => url.endsWith("/add-certificate") && /^\["[^"]+","(?:https?:|teams)/u.test(postData ?? "");

type Seen = { at: number; id: string; label: string; path: string; status: number };
export const seen: Seen[] = [];
export const trouble: { label: string; words: string }[] = [];

/** Each request to our two addresses carries its own pass; Chrome asks again at every redirect, so no other address ever gets one. */
export async function openPage(world: World, context: BrowserContext, label: string): Promise<Page> {
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Fetch.enable", { patterns: [world.teams, world.api, ...(world.others ?? [])].flatMap(hostsOf).map((base) => ({ requestStage: "Request" as const, urlPattern: `${base}/*` })) });
  cdp.on("Fetch.requestPaused", ({ request, requestId }) => {
    if (request.method === "POST" && asksPaidRead(request)) { note("STOPPED a paid read", new URL(request.url).pathname); void cdp.send("Fetch.failRequest", { errorReason: "Aborted", requestId }).catch(() => null); return; }
    const headers = Object.entries({ ...request.headers, ...headersFor(world, request.url) }).map(([name, value]) => ({ name, value: String(value) }));
    void cdp.send("Fetch.continueRequest", { headers, requestId }).catch(() => null);
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    const app = [world.teams, world.api, ...(world.others ?? [])].find((target) => hostsOf(target).includes(url.origin))?.app;
    if (!app) return;
    const type = response.request().resourceType();
    const id = response.headers()["x-vercel-id"];
    if (id && (type === "document" || type === "fetch" || type === "xhr")) seen.push({ at: Date.now(), id: id.split("::").at(-1)!, label, path: `${response.request().method()} ${app} ${url.pathname}`, status: response.status() });
    if (response.status() >= 400) trouble.push({ label, words: `${response.status()} ${response.request().method()} ${url.pathname}` });
  });
  page.on("console", (message) => { if (message.type() === "error") trouble.push({ label, words: `console: ${message.text().slice(0, 300)}` }); });
  page.on("pageerror", (error) => trouble.push({ label, words: `page error: ${String(error).slice(0, 300)}` }));
  // What a toast says is gone before a picture is taken.
  await page.exposeFunction("onlineSaid", (words: string) => { note("TOAST", label, words); trouble.push({ label, words: `toast: ${words}` }); });
  // Written as text: our TypeScript runner adds a helper no page has. On our own addresses alone, never on Stripe's.
  await page.addInitScript({ content: `globalThis.__name ??= (one) => one;
    if (${JSON.stringify([world.teams, world.api, ...(world.others ?? [])].flatMap(hostsOf))}.includes(location.origin)) {
      const told = new Set();
      new MutationObserver(() => { for (const one of document.querySelectorAll("[data-slot^=toast],[data-sonner-toast]")) { const words = one.innerText?.trim(); if (words && !told.has(words)) { told.add(words); globalThis.onlineSaid(words); } } }).observe(document, { childList: true, subtree: true });
    }` });
  return page;
}

export async function openPerson(world: World, name: string, options: object = PHONE): Promise<Person> {
  const context = await (await openBrowser()).newContext({ baseURL: world.teams.base, locale: "en-US", serviceWorkers: "block", timezoneId: "America/New_York", ...options });
  return { context, name, page: await openPage(world, context, name) };
}

let count = 0;
/** A picture and every word of what's on the screen. */
export async function look(page: Page, name: string, { full = true } = {}) {
  const file = `${String((count += 1)).padStart(3, "0")}-${name}`;
  await page.waitForTimeout(600);
  await page.screenshot({ animations: "disabled", fullPage: full, path: join(OUT, `${file}.png`), timeout: 20_000 }).catch((error: unknown) => note("no picture", name, String(error)));
  const words = await page.locator("body").innerText().catch(() => "");
  save(`words/${file}.txt`, `${page.url()}\n\n${words}\n\n${await page.locator("body").ariaSnapshot().catch(() => "")}`);
  note("LOOK", file, new URL(page.url()).pathname, words.replaceAll(/\s+/gu, " ").slice(0, 300));
}

/** One part of a row: it says how it went, how long it took, and the row goes on. */
export async function step(row: string, words: string, run: () => Promise<string | void>, page?: Page): Promise<boolean> {
  const from = Date.now();
  try {
    const said = await run();
    fact(row, `WORKS\t${words}${said ? `: ${said}` : ""} (${Date.now() - from} ms)`);
    return true;
  } catch (error) {
    fact(row, `FAILS\t${words}: ${String(error).split("\n").slice(0, 3).join(" ").slice(0, 400)}`);
    note(error);
    if (page) await look(page, `${row}-failed`).catch(() => null);
    return false;
  }
}

/** Vercel's own count of each request, from its log. */
export async function readLogs({ dep }: Target, from: number, until = Date.now()): Promise<any[]> {
  const rows = new Map<string, any>();
  let end = until;
  for (let n = 0; n < 200; n += 1) {
    const query = new URLSearchParams({ deploymentId: dep.id, endDate: String(end), environment: "preview", ownerId: requiredEnv("VERCEL_ORG_ID"), page: "0", projectId: dep.projectId, startDate: String(from) });
    const response = await fetch(`https://vercel.com/api/logs/request-logs?${query}`, { headers: { authorization: `Bearer ${requiredEnv("VERCEL_TOKEN")}` }, redirect: "error" });
    if (!response.ok) { note("logs answered", response.status); break; }
    const batch = ((await response.json()) as { rows: any[] }).rows;
    const before = rows.size;
    for (const row of batch) rows.set(row.requestId, row);
    const oldest = Math.min(...batch.map((row) => new Date(row.timestamp).getTime()));
    if (batch.length < 50 || !Number.isFinite(oldest) || rows.size === before) break;
    end = oldest + 1;
    await pause(200);
  }
  return [...rows.values()];
}
