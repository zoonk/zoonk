/* oxlint-disable no-console -- This CLI prints the findings it evaluates. */
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, type BrowserContextOptions, chromium } from "@playwright/test";
import { assertBrowserLaunchAllowed } from "../../packages/testing/src/browser-preflight.ts";
import { getMailboxCaptureUrl, getServiceUrl } from "../dev/config.mts";
import { type AlignmentFinding } from "./alignment-capture.mts";
import { alignmentLines, summaryLine } from "./alignment-summary.mts";
import { STEP, readWidths, widthsOf } from "./alignment-widths.mts";
import { evaluateFile } from "./alignment.mts";
import { installPageHelpers } from "./page-helpers.mts";
import { signIn } from "./sign-in.mts";
import { VIEWPORTS, VIEWPORT_NAMES, type ViewportName, pick } from "./viewports.mts";

const widest = Math.max(...VIEWPORT_NAMES.flatMap((name) => widthsOf(name)));
const narrowest = Math.min(...VIEWPORT_NAMES.flatMap((name) => widthsOf(name)));

const USAGE = `Usage: pnpm verify:widths [path...] [options]

Loads each path of this checkout's Main app (on pnpm start) once per screen size, resizes the window
through every width that size stands for (${narrowest} to ${widest} px, every ${STEP} px) and judges alignment at
each: a headline that ends on one word, a box that cuts its text, a line that ends on a separator.
Prints each fault once with the widths it showed at, then PASS or FAIL. Exits 1 on FAIL.

With no path it reads every page in the app's sitemap: every public page in every language.

  --email <address>    sign in as this learner, with the newest code the dev mailbox received
  --url <url>          the app's URL; this checkout's Portless URL by default
  --viewports <list>   every screen by default (${VIEWPORT_NAMES.join(", ")})
  --jobs <n>           windows open at once; 6 by default

pnpm verify:pages makes the same pass on each page it measures; this is for a change that reaches
many pages or languages, such as a translation, a headline or the public site's type.`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    email: { type: "string" },
    help: { default: false, short: "h", type: "boolean" },
    jobs: { default: "6", type: "string" },
    url: { type: "string" },
    viewports: { default: VIEWPORT_NAMES.join(","), type: "string" },
  },
});

const repository = resolve(import.meta.dirname, "../..");

/** How many pages pass between two lines of progress. */
const PROGRESS_EVERY = 20;

async function sitemapPaths(baseUrl: string) {
  const response = await fetch(new URL("/sitemap.xml", baseUrl));
  const sitemap = await response.text();

  return [...sitemap.matchAll(/<loc>(?<url>[^<]+)<\/loc>/gu)].map(
    (match) => new URL(match.groups?.url ?? "/").pathname,
  );
}

async function readAll({
  baseUrl,
  browser,
  paths,
  storageState,
  viewports,
}: {
  baseUrl: string;
  browser: Browser;
  paths: string[];
  storageState: BrowserContextOptions["storageState"];
  viewports: ViewportName[];
}) {
  // One window per pointer reads every size with it: a size differs from the next only in width.
  const pointers = [true, false]
    .map((touch) => viewports.filter((name) => Boolean(VIEWPORTS[name].hasTouch) === touch))
    .filter((sizes) => sizes.length > 0);

  const queue = paths.flatMap((path) => pointers.map((sizes) => ({ path, sizes })));
  const findings: AlignmentFinding[] = [];
  const total = queue.length;

  async function work() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [first = "laptop"] = next.sizes;
      // oxlint-disable-next-line no-await-in-loop -- Each window reads one page at a time.
      const context = await browser.newContext({ ...VIEWPORTS[first], storageState });

      try {
        // oxlint-disable-next-line no-await-in-loop -- Each window reads one page at a time.
        await context.addInitScript(installPageHelpers);

        findings.push(
          // oxlint-disable-next-line no-await-in-loop -- Each window reads one page at a time.
          ...(await readWidths(context, {
            ...next,
            app: "main",
            scheme: "light",
            url: new URL(next.path, baseUrl).toString(),
          })),
        );
      } finally {
        // oxlint-disable-next-line no-await-in-loop -- Each window reads one page at a time.
        await context.close();
      }

      const done = total - queue.length;

      if (done % (pointers.length * PROGRESS_EVERY) === 0) {
        console.error(`${done / pointers.length} of ${paths.length} pages read`);
      }
    }
  }

  await Promise.all(Array.from({ length: Number(values.jobs) }, () => work()));
  return findings;
}

if (values.help) {
  console.log(USAGE);
} else {
  const baseUrl =
    values.url ?? getServiceUrl({ currentDirectory: repository, serviceName: "main" });

  const viewports = pick(values.viewports, VIEWPORT_NAMES, "viewport");

  assertBrowserLaunchAllowed();

  const signedIn = values.email
    ? await signIn({
        app: "main",
        baseUrl,
        email: values.email,
        mailboxUrl: getMailboxCaptureUrl(
          getServiceUrl({ currentDirectory: repository, serviceName: "mailbox" }),
        ),
      })
    : undefined;

  const paths = positionals.length > 0 ? positionals : await sitemapPaths(baseUrl);
  const browser = await chromium.launch();

  try {
    const resized = await readAll({
      baseUrl,
      browser,
      paths,
      storageState: signedIn?.storageState,
      viewports,
    });

    const { findings, summary } = evaluateFile({ captures: [], resized });

    // An exception covers its page at every width, so listing each would bury what fails.
    const excepted = new Set(
      findings
        .filter((item) => item.exception)
        .map((item) => `${item.screen} ${item.configuration}`),
    );

    console.log(
      [
        ...alignmentLines(findings.filter((item) => !item.exception)),
        `${paths.length} pages at ${viewports.flatMap((name) => widthsOf(name)).length} widths each${excepted.size > 0 ? `; ${excepted.size} places with an exception aren't listed` : ""}`,
        summaryLine(summary),
      ].join("\n"),
    );

    process.exitCode = summary.failed ? 1 : 0;
  } finally {
    await browser.close();
  }
}
