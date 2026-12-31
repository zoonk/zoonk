import { createHash } from "node:crypto";
import { join } from "node:path";
import { type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { type AlignmentFinding, type Capture } from "./alignment-capture.mts";
import { readAlignment, webCapture } from "./alignment-probe.mts";
import { WEB_TABLE } from "./alignment-table.mts";
import { type DiscoveryLead, readDiscovery } from "./alignment-web.mts";
import { readWidths } from "./alignment-widths.mts";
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
import { findControlEdges } from "./control-edges.mts";
import { readCraft } from "./craft-probe.mts";
import { craftFindings } from "./craft.mts";
import { type Shortcuts } from "./keys.mts";
import { readLines } from "./lines-probe.mts";
import { lineFindings } from "./lines.mts";
import { placeFindings } from "./main-action.mts";
import { mainButtonFindings } from "./main-button.mts";
import { waitForNetworkIdle, watchNetwork } from "./network-quiet.mts";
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
  inlineRscPayload,
  pathOf,
  redactQuery,
  summarizePrefetches,
} from "./requests.mts";
import { readRoleFacts, roleFindings } from "./role-checks.mts";
import { measureServerCpu } from "./server-cpu.mts";
import { type WalkCoverage } from "./states.mts";
import { LOAD_TIMEOUT_MS } from "./tap.mts";
import { type Scheme, type ViewportName } from "./viewports.mts";
import {
  type PageWords,
  pageKind,
  readWords,
  summarizeWords,
  titleTopFindings,
  wordFindings,
} from "./words.mts";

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
  /** What the load's size fails at the other widths it stands for. */
  widths: AlignmentFinding[];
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
  const network = watchNetwork(page);

  try {
    await page.goto(new URL(path, target.baseUrl).toString(), { timeout: LOAD_TIMEOUT_MS });
    await waitForNetworkIdle(page, network);
  } finally {
    await context.close();
  }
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
    ...measureFrames({
      around: probe?.aroundFrames ?? [],
      fcp: fcpMs,
      main: probe?.mainFrames ?? [],
    }),
    ...summarizePrefetches(traffic.requests, probe?.timeOrigin ?? null),
    alignment: await page.evaluate(readAlignment, WEB_TABLE),
    barEnds: await page.evaluate(() => globalThis.zoonkBarEnds ?? []),
    blankSeenMs: probe?.blankFrames[0] ?? null,
    blockingMs: probe ? totalBlockingTime(probe.longTasks, fcpMs) : null,
    bytes: await page.evaluate(transferredBytes),
    craft: await page.evaluate(readCraft, DECLARED_GROUPS),
    discovery: await page.evaluate(readDiscovery, DECLARED_GROUPS),
    fcpMs,
    lcpMs: probe?.lcp ?? null,
    lines: await page.evaluate(readLines),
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

    const controlEdges = await findControlEdges({ cdp, page });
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

    const widths = await readWidths(target.browser, {
      app: target.app,
      own: false,
      path: redactQuery(path),
      scheme: schemes[0] ?? "light",
      sizes: [viewport],
      storageState: target.storageState,
      url,
    });

    const {
      alignment,
      barEnds,
      bytes,
      craft,
      discovery,
      lines,
      readable,
      roles,
      timeOrigin: _,
      words: text,
      ...measured
    } = loaded;

    const words = summarizeWords(text, pageKind(target.app, path));

    const measurement: LoadMeasurement = {
      ...measured,
      accessibility: [...appearances.accessibility, ...controlEdges],
      console: seen.console,
      lastPaintMs: paints.at(-1) ?? null,
      pageErrors: seen.pageErrors,
      regularContrast: appearances.regularContrast,
      requests: seen.requests,
      rscBytes: inlineRscPayload(html).length,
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
        ...mainButtonFindings(barEnds),
        ...wordFindings(words),
        ...placeFindings(words, { app: target.app, path }),
        ...titleTopFindings(words),
        ...craftFindings(craft, target.typeScale),
        ...lineFindings(lines),
        ...roleFindings(roles),
      ],
      frames: paints,
      framesDirectory: `${name}-frames`,
      mainThreadMs,
      path: redactQuery(path),
      readable,
      screenshots: appearances.screenshots,
      viewport,
      widths,
      words,
    };
  } finally {
    await context.close();
  }
}
