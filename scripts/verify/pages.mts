/* oxlint-disable unicorn/no-process-exit -- Help and invalid options exit the CLI before browser setup. */
/* oxlint-disable no-console -- This CLI measures one page load at a time, in order, and prints its report. */
import { mkdir, writeFile } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { assertBrowserLaunchAllowed } from "../../packages/testing/src/browser-preflight.ts";
import { getAppUrl } from "../dev/service-port.mts";
import { readActionNames } from "./actions.mts";
import { summaryLine } from "./alignment-summary.mts";
import { alignmentOfLoads, alignmentSection, isDiscovery } from "./alignment-web.mts";
import { compareWithBaseline, comparisonRows, readBaseline } from "./baseline.mts";
import { markBusy } from "./busy.mts";
import { type Finding } from "./checks.mts";
import { readTypeScale } from "./craft-scale.mts";
import { checkExposure, checkSchoolViewers } from "./exposure.mts";
import { readShortcuts } from "./keys.mts";
import { type LoadReport, measureLoad, warmUp } from "./measure.mts";
import { type SoakReport, judgeSoak, measureSoak, soakRows } from "./memory.mts";
import { type NavigationMode } from "./navigation-checks.mts";
import { type NavigationReport, measureNavigations } from "./navigations.mts";
import { pageTopComparisons } from "./page-top-comparisons.mts";
import { PAGE_OPTIONS, USAGE } from "./pages-usage.mts";
import { PRESS_VIEWPORTS, launchPressBrowser, pressSection } from "./press-report.mts";
import { type RenderReport, measureRender, renderRows } from "./queries.mts";
import { readableSection } from "./readable.mts";
import { printedReport, renderReport } from "./report.mts";
import { redactQuery, savedRequest } from "./requests.mts";
import { type RoleCapture, captureRoles, renderRoleSheets } from "./roles.mts";
import { findServerPid } from "./server-process.mts";
import { renderNavigationSheet, renderSheets } from "./sheets.mts";
import { signIn } from "./sign-in.mts";
import { walkStates } from "./states.mts";
import { SCHEMES, THROTTLING, VIEWPORT_NAMES, type ViewportName, pick } from "./viewports.mts";

const repository = resolve(import.meta.dirname, "../..");

function options() {
  try {
    return parseArgs({ allowPositionals: true, options: PAGE_OPTIONS });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${message.split(" To specify a positional argument")[0]}\n\n${USAGE}`);
    process.exit(2);
  }
}

const { positionals, values } = options();

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const served = resolve(values.checkout ?? repository);

const baseUrl = values.url ?? getAppUrl({ app: values.app, checkout: served });

const paths = positionals.length > 0 ? positionals : ["/"];
const viewports = pick(values.viewports, VIEWPORT_NAMES, "viewport");
const schemes = pick(values.schemes, SCHEMES, "scheme");
const stamp = new Date().toISOString().replaceAll(/[:.]/gu, "-");
const out = resolve(values.out ?? join(repository, "tmp/verify", stamp));
const serverPid = findServerPid(new URL(baseUrl));

assertBrowserLaunchAllowed();

const signedIn = values.email
  ? await signIn({ app: values.app, baseUrl, checkout: served, email: values.email })
  : undefined;

const learner = signedIn?.learner;

/** `--local-storage name=value` sets what the page keeps on the device, such as a collapsed sidebar. */
const localStorage = (values["local-storage"] ?? []).map((pair) => {
  const [name = "", ...value] = pair.split("=");
  return { name, value: value.join("=") };
});

const storageState =
  localStorage.length > 0
    ? {
        cookies: signedIn?.storageState.cookies ?? [],
        origins: [{ localStorage, origin: new URL(baseUrl).origin }],
      }
    : signedIn?.storageState;

const intruder = values.intruder
  ? await signIn({ app: values.app, baseUrl, checkout: served, email: values.intruder })
  : undefined;

if (values.app === "schools" && intruder) {
  checkSchoolViewers(learner, intruder.learner);
}

const baseline = values.baseline ? await readBaseline(resolve(values.baseline)) : null;
const laps = Number(values.soak ?? 0);

await mkdir(out, { recursive: true });
/**
 * Back-to-back runs of the same build at 2 runnable tasks per core agreed within 1% (6% for server
 * CPU); at 4.6 per core single loads swung by seconds.
 */
const loadPerCore = () => (loadavg()[0] ?? 0) / availableParallelism();
const BUSY_LOAD_PER_CORE = 3;
const loadAtStart = loadPerCore();
const browser = await chromium.launch();

const press = values.press
  ? { browser: await launchPressBrowser(), seen: new Set<string>() }
  : undefined;

const actions = readActionNames({ app: values.app, repository: served });

const queries = values.queries ? resolve(values.queries) : undefined;

const target = {
  actions,
  app: values.app,
  baseUrl,
  browser,
  out,
  queries,
  serverPid,
  shortcuts: await readShortcuts(served),
  storageState,
  throttle: values.throttle,
  typeScale: readTypeScale(served),
};

function navigationMode(): NavigationMode {
  if (values.early) {
    return "early";
  }

  return values["no-prefetch"] ? "noPrefetch" : "prefetched";
}

const mode = navigationMode();

const loads: LoadReport[] = [];
const navigations: NavigationReport[] = [];
const sheets: string[] = [];
const roles: RoleCapture[] = [];
let soak: SoakReport | null = null;
const renders: RenderReport[] = [];

const navigationViewports: ViewportName[] = viewports.filter(
  (viewport) => viewport === "phone" || viewport === "laptop",
);

const walkViewports: ViewportName[] = values.press
  ? viewports.filter((viewport) => PRESS_VIEWPORTS.includes(viewport))
  : navigationViewports;

try {
  for (const path of paths) {
    // oxlint-disable-next-line no-await-in-loop -- Each path warms the server just before its own loads are timed.
    await warmUp(target, path);

    for (const viewport of viewports) {
      // oxlint-disable-next-line no-await-in-loop -- Loads are timed one at a time, so they don't compete for the CPU and the server they measure.
      const load = await measureLoad(target, { path, schemes, viewport });

      // Craft's X3 on the two sizes the craft read uses: what a person's taps and typing move. With
      // --press, also on a tablet, every press judged pass or fail.
      if (walkViewports.includes(viewport)) {
        // oxlint-disable-next-line no-await-in-loop -- The walk runs between timed loads, so it never competes with one.
        const { findings, pressRecords, ...coverage } = await walkStates(target, {
          capture: values.roles
            ? async (page, state) => {
                roles.push(...(await captureRoles(page, { out, path, state, viewport })));
              }
            : undefined,
          path,
          press,
          viewport,
        });

        load.walk = coverage;
        load.pressRecords = pressRecords;
        load.findings.push(...findings);
      }

      const failing = load.findings.filter((finding) => finding.level === "fail").length;

      if (!values.failures || failing > 0) {
        console.log(
          `${path} ${viewport}: ${failing} failing, ${load.findings.length - failing} to look at`,
        );
      }

      for (const finding of load.findings.filter((item) => item.level === "fail")) {
        console.log(`  ${finding.check}: ${finding.message}`);
      }

      loads.push(load);
    }
  }

  if (values.nav && paths.length > 1) {
    for (const viewport of navigationViewports.length > 0
      ? navigationViewports
      : viewports.slice(0, 1)) {
      // oxlint-disable-next-line no-await-in-loop -- Taps are timed one screen at a time, so they don't compete for the CPU.
      navigations.push(...(await measureNavigations(target, { mode, paths, viewport })));
    }
  }

  for (const path of queries ? paths : []) {
    // oxlint-disable-next-line no-await-in-loop -- Each render's statements are read alone from the server's log, so renders can't overlap.
    const render = await measureRender({
      baseUrl,
      file: queries ?? "",
      path,
      production: loads.every((load) => load.production),
      repository: served,
      storageState,
    });

    renders.push({ ...render, path: redactQuery(path) });
  }

  if (laps > 0) {
    soak = await measureSoak(target, { laps, paths });
  }

  sheets.push(
    ...(await renderSheets(browser, { baseline: baseline?.loads ?? [], loads })),
    ...(await renderNavigationSheet(browser, { navigations, out })),
    ...(values.roles
      ? await renderRoleSheets(browser, {
          captures: roles,
          out,
          paths,
          viewports: navigationViewports,
        })
      : []),
  );
} finally {
  await browser.close();
  await press?.browser.close();
}

const production = loads.every((load) => load.production);

// Discovery leads print with the alignment report, apart from what fails; the rest stays here.
const alignment = alignmentOfLoads(loads);

const loadAtEnd = loadPerCore();
const busy = Math.max(loadAtStart, loadAtEnd) > BUSY_LOAD_PER_CORE;
const judge = (findings: Finding[]) => (busy ? markBusy(findings) : findings);

const judgedLoads = loads.map((load) => ({
  ...load,
  findings: judge(load.findings.filter((finding) => !isDiscovery(finding))),
}));

const judgedNavigations = navigations.map((hop) => ({ ...hop, findings: judge(hop.findings) }));

const exposures = learner
  ? await checkExposure({ baseUrl, intruder: intruder?.storageState, learner, paths })
  : [];

const comparison = baseline
  ? compareWithBaseline(baseline.loads, loads, {
      sameSettings: baseline.throttle === values.throttle,
    })
  : null;

const header = [
  `Target: ${baseUrl} (${production ? "production build" : "next dev: speed, skeletons and prefetching aren't judged; measure them on pnpm start"})`,
  `Throttled: ${values.throttle ? `${THROTTLING.cpuRate}× CPU, slow 4G` : "no"}; signed in: ${values.email ?? "no"}; server CPU: ${serverPid ? `pid ${serverPid}` : "not measured"}`,
  ...(values.nav
    ? [
        `Taps: ${{ early: "right after a cold load showed its content, before its code was ready", noPrefetch: "with the next pages' prefetches blocked", prefetched: "after the page's prefetches landed" }[mode]}`,
      ]
    : []),
  `Output: ${out}`,
  `Machine load: ${loadAtStart.toFixed(1)} runnable tasks per core at the start, ${loadAtEnd.toFixed(1)} at the end${busy ? " (busy: speed, memory and regressions are inconclusive; main-thread work and counts still hold)" : ""}`,
];

const report = renderReport({
  extra: [
    ...renders.map(({ findings, path }) => ({
      findings: judge(findings),
      place: { page: path, screen: "its render" },
    })),
    ...exposures.map(({ findings, path, viewer }) => ({
      findings,
      place: { page: path, screen: viewer },
    })),
    ...(soak
      ? [
          {
            findings: judge(judgeSoak(soak)),
            place: { page: "memory", screen: `${soak.laps} laps` },
          },
        ]
      : []),
    ...pageTopComparisons(loads).map(({ finding, path, viewport }) => ({
      findings: [finding],
      place: { page: path, screen: viewport },
    })),
    ...(comparison?.findings ?? []).map(({ finding, path, viewport }) => ({
      findings: judge([finding]),
      place: { page: path, screen: viewport },
    })),
  ],
  header: [
    ...header,
    ...(learner
      ? [
          `Exposure: each path opened signed out${intruder ? ` and as ${values.intruder}` : ""} must not carry ${learner.schoolNames?.length ? "the viewer’s identity or anyone’s name from their school" : `${learner.email}'s email, account id or full name`}`,
        ]
      : []),
    ...(baseline ? [`Baseline: ${values.baseline}`] : []),
  ],
  loads: judgedLoads,
  navigations: judgedNavigations,
  out,
  sections: [
    ...alignmentSection(alignment.findings),
    ...renderRows(renders),
    ...(soak ? soakRows(soak) : []),
    ...(comparison ? comparisonRows(comparison) : []),
    ...(baseline ? readableSection(baseline.loads, loads) : []),
    ...(values.press ? pressSection(loads, out) : []),
  ],
  sheets,
});

await writeFile(join(out, "report.md"), `${report.markdown}\n`);

await writeFile(join(out, "alignment.json"), JSON.stringify(alignment, null, 2));

await writeFile(
  join(out, "report.json"),
  JSON.stringify(
    {
      baseUrl,
      exposures,
      loadPerCore: { end: loadAtEnd, start: loadAtStart },
      loads: judgedLoads.map((load) => ({ ...load, requests: load.requests.map(savedRequest) })),
      navigations: judgedNavigations.map((hop) => ({
        ...hop,
        requests: hop.requests.map(savedRequest),
      })),
      renders,
      soak,
      throttle: values.throttle,
    },
    null,
    2,
  ),
);

console.log(
  printedReport({ alignment: alignment.findings, failuresOnly: values.failures, out, report }),
);

console.log(summaryLine(alignment.summary));
process.exitCode = report.failures > 0 || alignment.summary.failed ? 1 : 0;
