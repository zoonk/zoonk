import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import {
  type Browser,
  type BrowserContextOptions,
  type CDPSession,
  type Page,
} from "@playwright/test";
import {
  WCAG_TARGET_SIZE_RULE,
  describeViolations,
  resumeAnimations,
  settleAnimations,
  stillAnimations,
} from "../../packages/testing/src/accessibility/scan.ts";
import {
  TARGET_SELECTOR,
  findSmallTargets,
  sampleTargets,
} from "../../packages/testing/src/accessibility/target-size.ts";
import { type LoadMeasurement } from "./checks.mts";
import { neutralTextOnly } from "./contrast.mts";
import { watchMainButton } from "./main-button.mts";
import { watchNetwork } from "./network-quiet.mts";
import { installPageHelpers } from "./page-helpers.mts";
import { installProbe, readProbe } from "./probe.mts";
import { type RequestRecord } from "./requests.mts";
import { screenshot as takeScreenshot } from "./screenshot.mts";
import { type Scheme, THROTTLING, VIEWPORTS, type ViewportName } from "./viewports.mts";

const QUIET_MS = 1000;
const QUIET_LIMIT_MS = 10_000;
const QUIET_POLL_MS = 250;
const ANIMATION_WAIT_MS = 3000;
const ANIMATION_TRIES = 5;
const CONSOLE_TEXT_LENGTH = 500;
const FRAME_NAME_DIGITS = 5;
const SCREENCAST = { format: "jpeg", maxHeight: 1600, maxWidth: 800, quality: 60 } as const;

/**
 * Run through DevTools' evaluate rather than a script tag, so the page keeps its own Content
 * Security Policy.
 */
const axeScript = readFileSync(
  createRequire(resolve(import.meta.dirname, "../../packages/testing/package.json")).resolve(
    "axe-core/axe.min.js",
  ),
  "utf8",
);

type Violations = Parameters<typeof describeViolations>[0];

const SANDBOXED_FRAME = 'iframe[sandbox]:not([sandbox~="allow-scripts"])';

function recordTraffic(page: Page, actions: Map<string, string>) {
  const traffic = {
    console: [] as LoadMeasurement["console"],
    network: watchNetwork(page),
    pageErrors: [] as string[],
    requests: [] as RequestRecord[],
  };

  const records = new Map<object, RequestRecord>();

  page.on("request", (request) => {
    const headers = request.headers();

    const record: RequestRecord = {
      action: actions.get(headers["next-action"] ?? ""),
      at: Date.now(),
      headers,
      method: request.method(),
      resourceType: request.resourceType(),
      url: request.url(),
    };

    records.set(request, record);
    traffic.requests.push(record);
  });

  page.on("response", (response) => {
    Object.assign(records.get(response.request()) ?? {}, { status: response.status() });
  });

  page.on("requestfailed", (request) => {
    Object.assign(records.get(request) ?? {}, {
      failure: request.failure()?.errorText ?? "failed",
    });
  });

  page.on("console", (message) => {
    const type = message.type();

    // Script-disabled srcdoc rejects init probes before they can identify the frame.
    const blockedProbe =
      message.args().length === 0 &&
      message.location().url === "about:srcdoc" &&
      message.text() ===
        "Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed and the 'allow-scripts' permission is not set.";

    if ((type === "error" || type === "warning") && !blockedProbe) {
      traffic.console.push({ text: message.text().slice(0, CONSOLE_TEXT_LENGTH), type });
    }
  });

  page.on("pageerror", (error) => traffic.pageErrors.push(error.message));
  return traffic;
}

export type Traffic = ReturnType<typeof recordTraffic>;

export async function waitForQuiet(page: Page, traffic: Traffic): Promise<boolean> {
  const deadline = Date.now() + QUIET_LIMIT_MS;

  while (Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- Polls the page until it's quiet.
    const probe = await page.evaluate(readProbe);
    const domQuiet = probe ? probe.now - probe.lastMutationAt >= QUIET_MS : true;

    if (domQuiet && traffic.network.quietFor(QUIET_MS)) {
      return true;
    }

    // oxlint-disable-next-line no-await-in-loop -- Waits between polls.
    await page.waitForTimeout(QUIET_POLL_MS);
  }

  return false;
}

type Screen = {
  actions: Map<string, string>;
  baseUrl?: string;
  browser: Browser;
  scheme: Scheme;
  storageState?: BrowserContextOptions["storageState"];
  viewport: ViewportName;
};

/** A page to look at, in any browser. */
export async function openScreen({
  actions,
  baseUrl,
  browser,
  scheme,
  storageState,
  viewport,
}: Screen) {
  const context = await browser.newContext({
    ...VIEWPORTS[viewport],
    baseURL: baseUrl,
    colorScheme: scheme,
    storageState,
  });

  await context.addInitScript(installProbe);
  await context.addInitScript(watchMainButton);
  await context.addInitScript(installPageHelpers);
  // A caret blink produces screencast frames even when the caret is transparent, and `next dev`
  // draws its badge over the bottom bar's first button, which no learner sees.
  await context.addInitScript(() => {
    const style = new CSSStyleSheet();

    style.replaceSync(`
      * { caret-animation: manual !important; }
      [data-slot=input-otp-slot] .animate-caret-blink { animation: none !important; }
      nextjs-portal { display: none !important; }
    `);

    document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
  });

  const page = await context.newPage();
  return { context, page, traffic: recordTraffic(page, actions) };
}

/** A page to measure, through Chromium's own session. */
export async function openPage({ throttle, ...screen }: Screen & { throttle: boolean }) {
  const { context, page, traffic } = await openScreen(screen);
  const cdp = await context.newCDPSession(page);
  // Thread time counts only the main thread's own work, so a busy machine barely moves it.
  await cdp.send("Performance.enable", { timeDomain: "threadTicks" });

  if (throttle) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLING.cpuRate });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", THROTTLING.network);
  }

  return { cdp, context, page, traffic };
}

export async function readMainThreadMs(cdp: CDPSession): Promise<number> {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return (metrics.find((metric) => metric.name === "TaskDuration")?.value ?? 0) * 1000;
}

export async function unthrottle(cdp: CDPSession) {
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  await cdp.send("Network.emulateNetworkConditions", {
    downloadThroughput: -1,
    latency: 0,
    offline: false,
    uploadThroughput: -1,
  });
}

/**
 * axe measures what shows of a target, and a row halfway under a pinned bar shows too little of itself
 * until the page scrolls. Sent to the page, where axe and the page's helpers are.
 */
function leaveOutScrolledUnder({ violations }: { violations: Violations }): Violations {
  const isUnderBar = ({ any, element }: Violations[number]["nodes"][number]) =>
    any.some(
      ({ id, relatedNodes = [] }) =>
        id === "target-size" &&
        relatedNodes.length > 0 &&
        relatedNodes.every(
          (over) =>
            element && over.element && globalThis.zoonkPage.scrollsClear(element, over.element),
        ),
    );

  return violations
    .map((violation) => ({
      ...violation,
      nodes: violation.nodes.filter((node) => !isUnderBar(node)),
    }))
    .filter(({ nodes }) => nodes.length > 0);
}

/** Scanned with more contrast asked for, where the app keeps WCAG AA; its regular look is softer. */
async function scanAccessibility(page: Page, where: string) {
  await page.evaluate(stillAnimations);

  for (let attempt = 0; attempt < ANIMATION_TRIES; attempt += 1) {
    // oxlint-disable-next-line no-await-in-loop -- An animation can start as another ends.
    if ((await page.evaluate(settleAnimations, ANIMATION_WAIT_MS)) === 0) {
      break;
    }
  }

  if (!(await page.evaluate("Boolean(globalThis.axe)"))) {
    await page.evaluate(axeScript);
  }

  // Neutral text meets WCAG AA in the regular look too; colored marks there are soft by design.
  const regular: Violations = await page.evaluate(
    `axe.run({ exclude: [${JSON.stringify(SANDBOXED_FRAME)}] }, { resultTypes: ['violations'], runOnly: ['color-contrast'] }).then((results) => results.violations)`,
  );

  await page.emulateMedia({ contrast: "more" });

  const violations: Violations = await page.evaluate(
    `axe.run({ exclude: [${JSON.stringify(SANDBOXED_FRAME)}] }, { elementRef: true, resultTypes: ['violations'], rules: ${JSON.stringify(WCAG_TARGET_SIZE_RULE)} }).then(${String(leaveOutScrolledUnder)})`,
  );

  // Excluding a frame also excludes its element; check its own rules without entering it.
  const frameViolations: Violations =
    (await page.locator(SANDBOXED_FRAME).count()) > 0
      ? await page.evaluate(
          `axe.run({ include: [${JSON.stringify(SANDBOXED_FRAME)}] }, { iframes: false, resultTypes: ['violations'], runOnly: axe.getRules().map((rule) => rule.ruleId).filter((id) => id.startsWith('frame-')) }).then((results) => results.violations)`,
        )
      : [];

  const targets = findSmallTargets(await page.evaluate(sampleTargets, TARGET_SELECTOR));
  await page.evaluate(resumeAnimations);
  await page.emulateMedia({ contrast: "no-preference" });

  return {
    failing: [
      ...describeViolations([...violations, ...frameViolations], where).failing,
      ...targets,
    ],
    regular: describeViolations(neutralTextOnly(regular), where).failing,
  };
}

export function frameFile(ms: number): string {
  return `${String(ms).padStart(FRAME_NAME_DIGITS, "0")}ms.jpg`;
}

export async function saveFrames({
  directory,
  frames,
  timeOrigin,
}: {
  directory: string;
  frames: { data: string; timestamp: number }[];
  timeOrigin: number;
}): Promise<number[]> {
  const timed = frames
    .map((frame) => ({ ...frame, ms: Math.round(frame.timestamp * 1000 - timeOrigin) }))
    .filter((frame) => frame.ms >= 0);

  await mkdir(directory, { recursive: true });

  await Promise.all(
    timed.map(async (frame) =>
      writeFile(join(directory, frameFile(frame.ms)), frame.data, "base64"),
    ),
  );

  return timed.map((frame) => frame.ms);
}

export async function recordScreencast(cdp: CDPSession) {
  const frames: { data: string; timestamp: number }[] = [];

  function keep(frame: { data: string; metadata: { timestamp?: number }; sessionId: number }) {
    frames.push({ data: frame.data, timestamp: frame.metadata.timestamp ?? 0 });
    void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => null);
  }

  cdp.on("Page.screencastFrame", keep);
  await cdp.send("Page.startScreencast", SCREENCAST);

  async function stop() {
    await cdp.send("Page.stopScreencast");
    cdp.off("Page.screencastFrame", keep);
  }

  return { frames, stop };
}

/** The full-page screenshot ends touch emulation until the next load, so it comes after the scan. */
export async function checkSchemes(
  page: Page,
  { name, schemes }: { name: string; schemes: Scheme[] },
) {
  const accessibility = new Set<string>();
  const regularContrast = new Set<string>();
  const screenshots: string[] = [];

  async function showScheme(colorScheme: Scheme) {
    await page.emulateMedia({ colorScheme });
    const scan = await scanAccessibility(page, "axe");
    const screenshot = `${name}-${colorScheme}.png`;
    await takeScreenshot(page, { fullPage: true, path: screenshot });
    return { scan, screenshot };
  }

  for (const colorScheme of schemes) {
    // oxlint-disable-next-line no-await-in-loop -- The screen shows one scheme at a time, so each is scanned and shot before the next.
    const { scan, screenshot } = await showScheme(colorScheme);

    for (const finding of scan.failing) {
      accessibility.add(finding);
    }

    for (const finding of scan.regular) {
      regularContrast.add(finding);
    }

    screenshots.push(screenshot);
  }

  return { accessibility: [...accessibility], regularContrast: [...regularContrast], screenshots };
}
