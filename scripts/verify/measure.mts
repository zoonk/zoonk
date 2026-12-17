import { createHash } from "node:crypto";
import { join } from "node:path";
import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  type Request,
} from "@playwright/test";
import { type Capture } from "./alignment-capture.mts";
import { readAlignment, webCapture } from "./alignment-probe.mts";
import { WEB_TABLE } from "./alignment-table.mts";
import { type DiscoveryLead, readDiscovery } from "./alignment-web.mts";
import {
  type Traffic,
  checkSchemes,
  openPage,
  readMainThreadMs,
  recordScreencast,
  saveFrames,
  unthrottle,
  waitForQuiet,
} from "./browser.mts";
import { type Finding, type LoadMeasurement, judgeLoad, totalBlockingTime } from "./checks.mts";
import { measureFrames } from "./content-frames.mts";
import { readCraft } from "./craft-probe.mts";
import { craftFindings } from "./craft.mts";
import { type Shortcuts } from "./keys.mts";
import { type PressRecord } from "./press-walk.mts";
import {
  findOverflow,
  findTruncated,
  isNextDev,
  readProbe,
  transferredBytes,
  visibleLinks,
} from "./probe.mts";
import { readStatements } from "./queries.mts";
import { type Readable, readReadable } from "./readable.mts";
import {
  classifyRequest,
  inlineRscCharacters,
  pathOf,
  redactQuery,
  summarizePrefetches,
} from "./requests.mts";
import { readRoleFacts, roleFindings } from "./role-checks.mts";
import { readCpuMs } from "./server-process.mts";
import { type WalkCoverage } from "./states.mts";
import { LOAD_TIMEOUT_MS } from "./tap.mts";
import { type Scheme, type ViewportName } from "./viewports.mts";
import {
  type PageWords,
  pageKind,
  placeFindings,
  readWords,
  summarizeWords,
  titleTopFindings,
  wordFindings,
} from "./words.mts";

export const NETWORK_IDLE_MS = 15_000;

export type Target = {
  actions: Map<string, string>;
  app: string;
  queries?: string;
  baseUrl: string;
  browser: Browser;
  out: string;
  serverPid: number | null;
  shortcuts: Shortcuts | null;
  storageState?: BrowserContextOptions["storageState"];
  throttle: boolean;
  typeScale: number[];
};

export type LoadReport = LoadMeasurement & {
  alignment: Capture;
  discovery: DiscoveryLead[];
  bytes: { html: number; scripts: number; total: number };
  mainThreadMs: number;
  database: { count: number; ms: number } | null;
  findings: Finding[];
  frames: number[];
  framesDirectory: string;
  path: string;
  screenshots: string[];
  viewport: ViewportName;
  words: PageWords;
  walk?: WalkCoverage;
  pressRecords?: PressRecord[];
  /** What a learner can read on it, which `--baseline` compares. */
  readable: Readable;
};

const QUERY_HASH_LENGTH = 8;

/** Craft's E1 and E3 measure past their 24 px cap inside these. */
const DECLARED_GROUPS = WEB_TABLE.pieces.map((piece) => piece.web.group).join(", ");

export function slug(path: string): string {
  const { search } = new URL(path, "http://slug.invalid");

  const name =
    redactQuery(path)
      .replaceAll(/[^a-z0-9]+/giu, "-")
      .replaceAll(/^-|-$/gu, "") || "home";

  const hash = createHash("sha256").update(search).digest("hex").slice(0, QUERY_HASH_LENGTH);
  return search ? `${name}-${hash}` : name;
}

/**
 * An unmeasured load first, so the measured ones time the page's steady cost rather than the first
 * request's compiling and cache filling.
 */
export async function warmUp(target: Target, path: string) {
  const context = await target.browser.newContext({ storageState: target.storageState });
  const page = await context.newPage();

  try {
    await page.goto(new URL(path, target.baseUrl).toString(), { timeout: LOAD_TIMEOUT_MS });
    await page.waitForLoadState("networkidle", { timeout: NETWORK_IDLE_MS }).catch(() => null);
  } finally {
    await context.close();
  }
}

type ServerLoad = { context: BrowserContext; serverPid: number; url: string };

const SERVER_QUIET_MS = 1000;
const SERVER_POLL_MS = 100;

/**
 * Whether every request finished and a second passed with none starting. Playwright's network idle
 * never comes here: the browser answers a public page's prefetch from its cache and checks it again
 * in the background (`stale-while-revalidate`), and never reports that request as finished, so one
 * of those counts as done at its response.
 */
function watchRequests(tab: Page) {
  const waiting = new Set<Request>();
  const traffic = { lastAt: Date.now() };

  function settle(request: Request) {
    waiting.delete(request);
    traffic.lastAt = Date.now();
  }

  tab.on("request", (request) => {
    waiting.add(request);
    traffic.lastAt = Date.now();
  });

  tab.on("response", (response) => {
    if (response.headers()["cache-control"]?.includes("stale-while-revalidate")) {
      settle(response.request());
    }
  });

  tab.on("requestfinished", settle);
  tab.on("requestfailed", settle);

  const quiet = () => waiting.size === 0 && Date.now() - traffic.lastAt >= SERVER_QUIET_MS;

  return async function untilQuiet(): Promise<boolean> {
    const deadline = Date.now() + NETWORK_IDLE_MS;

    while (!quiet() && Date.now() < deadline) {
      // oxlint-disable-next-line no-await-in-loop -- Polls the tab until its requests finish.
      await tab.waitForTimeout(SERVER_POLL_MS);
    }

    return quiet();
  };
}

/** Null when the load never went quiet, so its CPU isn't the page's. */
async function serverCpuOfLoad({ context, serverPid, url }: ServerLoad): Promise<number | null> {
  const tab = await context.newPage();
  const untilQuiet = watchRequests(tab);

  try {
    const before = readCpuMs(serverPid);
    await tab.goto(url, { timeout: LOAD_TIMEOUT_MS, waitUntil: "load" });
    const quiet = await untilQuiet();
    const after = readCpuMs(serverPid);
    return !quiet || before === null || after === null ? null : after - before;
  } finally {
    await tab.close();
  }
}

/**
 * The server's work for the page: its document, data and prefetches. Another tab of the measured
 * browser already holds the static files, which a CDN serves in production, and the time zone
 * cookie, whose first write reloads a dated page. Node collects its garbage in some loads and not
 * in others, so the lower of two loads is the page's own.
 */
async function measureServerCpu(load: ServerLoad): Promise<number | null> {
  const first = await serverCpuOfLoad(load);
  const second = first === null ? null : await serverCpuOfLoad(load);
  const measured = [first, second].filter((cpu) => cpu !== null);
  return measured.length > 0 ? Math.min(...measured) : null;
}

async function readLoadedPage(page: Page, traffic: Traffic) {
  const prefetched = new Set(
    traffic.requests
      .filter((request) => classifyRequest(request) === "prefetch")
      .map((request) => pathOf(request.url)),
  );

  const links = await page.evaluate(visibleLinks);
  const probe = await page.evaluate(readProbe);
  const fcpMs = probe?.fcp ?? null;

  return {
    ...measureFrames(probe?.mainFrames ?? [], fcpMs),
    ...summarizePrefetches(traffic.requests, probe?.timeOrigin ?? null),
    alignment: await page.evaluate(readAlignment, WEB_TABLE),
    blankSeenMs: probe?.blankFrames[0] ?? null,
    blockingMs: probe ? totalBlockingTime(probe.longTasks, fcpMs) : null,
    bytes: await page.evaluate(transferredBytes),
    craft: await page.evaluate(readCraft, DECLARED_GROUPS),
    discovery: await page.evaluate(readDiscovery, DECLARED_GROUPS),
    fcpMs,
    lcpMs: probe?.lcp ?? null,
    overflow: await page.evaluate(findOverflow),
    production: !(await page.evaluate(isNextDev)),
    readable: await page.evaluate(readReadable),
    roles: await page.evaluate(readRoleFacts),
    shifts: probe?.shifts ?? [],
    skeletonLastMs: probe?.skeletonFrames.at(-1) ?? null,
    skeletonSeenMs: probe?.skeletonFrames[0] ?? null,
    timeOrigin: await page.evaluate(() => performance.timeOrigin),
    truncated: await page.evaluate(findTruncated),
    unprefetchedLinks: links
      .filter((link) => !prefetched.has(link))
      .map((link) => redactQuery(link)),
    words: await page.evaluate(readWords),
  };
}

/**
 * Dark mode is `prefers-color-scheme` in CSS alone, so switching it restyles the same screen in
 * place.
 */
export async function measureLoad(
  target: Target,
  { path, schemes, viewport }: { path: string; schemes: Scheme[]; viewport: ViewportName },
): Promise<LoadReport> {
  const { cdp, context, page, traffic } = await openPage({
    ...target,
    scheme: schemes[0] ?? "light",
    viewport,
  });

  const screencast = await recordScreencast(cdp);

  try {
    const workBefore = await readMainThreadMs(cdp);
    const from = Date.now();
    const url = new URL(path, target.baseUrl).toString();
    const response = await page.goto(url, { timeout: LOAD_TIMEOUT_MS, waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: NETWORK_IDLE_MS }).catch(() => null);
    const settled = await waitForQuiet(page, traffic);
    const window = { from, to: Date.now() };
    const mainThreadMs = (await readMainThreadMs(cdp)) - workBefore;
    await screencast.stop();
    const loaded = await readLoadedPage(page, traffic);
    // Chrome's in-page navigation timing can put a streamed page's first byte before the network
    // delivered it, so the time comes from the network layer.
    const responseStart = response?.request().timing().responseStart ?? -1;

    if (target.throttle) {
      await unthrottle(cdp);
    }

    const name = join(target.out, slug(path), viewport);

    const paints = await saveFrames({
      directory: `${name}-frames`,
      frames: screencast.frames,
      timeOrigin: loaded.timeOrigin,
    });

    const appearances = await checkSchemes(page, { name, schemes });
    const html = (await response?.text().catch(() => "")) ?? "";

    // Read before the tab closes, so what it still polls reaches neither this report nor the
    // server while its CPU is read.
    const seen = {
      console: [...traffic.console],
      pageErrors: [...traffic.pageErrors],
      requests: traffic.requests.map((request) => ({ ...request })),
    };

    await page.close();

    const serverCpuMs = target.serverPid
      ? await measureServerCpu({ context, serverPid: target.serverPid, url })
      : null;

    const {
      alignment,
      bytes,
      craft,
      discovery,
      readable,
      roles,
      timeOrigin: _,
      words: text,
      ...measured
    } = loaded;

    const words = summarizeWords(text, pageKind(target.app, path));

    const measurement: LoadMeasurement = {
      ...measured,
      accessibility: appearances.accessibility,
      console: seen.console,
      lastPaintMs: paints.at(-1) ?? null,
      pageErrors: seen.pageErrors,
      regularContrast: appearances.regularContrast,
      requests: seen.requests,
      rscBytes: inlineRscCharacters(html),
      serverCpuMs,
      settled,
      ttfbMs: responseStart >= 0 ? responseStart : null,
    };

    const statements = target.queries ? readStatements(target.queries, window) : null;

    return {
      ...measurement,
      alignment: webCapture({
        app: target.app,
        page: alignment,
        path: redactQuery(path),
        scheme: schemes[0] ?? "light",
        viewport,
      }),
      bytes,
      database: statements && {
        count: statements.length,
        ms: statements.reduce((total, statement) => total + statement.ms, 0),
      },
      discovery,
      findings: [
        ...judgeLoad(measurement),
        ...wordFindings(words),
        ...placeFindings(words, { app: target.app, path }),
        ...titleTopFindings(words),
        ...craftFindings(craft, target.typeScale),
        ...roleFindings(roles),
      ],
      frames: paints,
      framesDirectory: `${name}-frames`,
      mainThreadMs,
      path: redactQuery(path),
      readable,
      screenshots: appearances.screenshots,
      viewport,
      words,
    };
  } finally {
    await context.close();
  }
}
