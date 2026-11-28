import { join, relative } from "node:path";
import { type AlignmentFinding } from "./alignment-capture.mts";
import { alignmentLines } from "./alignment-summary.mts";
import { CLS_DIGITS, type Finding, cumulativeLayoutShift } from "./checks.mts";
import { isCraftLead } from "./craft-rules.mts";
import { type LoadReport } from "./measure.mts";
import { type NavigationReport } from "./navigations.mts";
import { classifyRequest } from "./requests.mts";
import { WORD_BUDGET } from "./words.mts";

export type Place = { page: string; screen: string };
type Group = Finding & { values: number[]; where: Place[] };

const KILOBYTE = 1024;
const PERCENT = 100;
const TENTH = 10;

function format(value: number | null, unit = " ms"): string {
  return value === null ? "–" : `${Math.round(value)}${unit}`;
}

/** Craft's pixels keep their tenth: 13.5 px text is off the type scale where 14 px isn't. */
function formatValue(value: number, unit: string | undefined): string {
  if (unit === "CLS") {
    return value.toFixed(CLS_DIGITS);
  }

  const shown = unit === "px" ? Math.round(value * TENTH) / TENTH : Math.round(value);
  return `${shown} ${unit ?? ""}`.trim();
}

function groupFindings(entries: { findings: Finding[]; place: Place }[]): Group[] {
  const groups = new Map<string, Group>();

  for (const { findings, place } of entries) {
    for (const finding of findings) {
      const key = `${finding.level} ${finding.check} ${finding.message}`;
      const group = groups.get(key) ?? { ...finding, values: [], where: [] };

      // A message logged twice in one load is still one place.
      if (!group.where.some((seen) => seen.page === place.page && seen.screen === place.screen)) {
        group.where.push(place);
      }

      if (finding.value !== undefined) {
        group.values.push(finding.value);
      }

      groups.set(key, group);
    }
  }

  return [...groups.values()];
}

function describePlaces(places: Place[], screensPerPage: Map<string, number>): string {
  const pages = Map.groupBy(places, (place) => place.page);

  return [...pages]
    .map(([page, here]) =>
      here.length === screensPerPage.get(page)
        ? `${page} (every screen)`
        : `${page} (${here.map((place) => place.screen).join(", ")})`,
    )
    .join("; ");
}

function groupLine(group: Group, screensPerPage: Map<string, number>): string {
  const low = Math.min(...group.values);
  const high = Math.max(...group.values);

  const range =
    low === high
      ? formatValue(low, group.unit)
      : `${formatValue(low, group.unit)}–${formatValue(high, group.unit)}`;

  const measured = group.values.length > 0 ? ` [${range}]` : "";
  return `- **${group.check}**${measured}: ${group.message} — ${describePlaces(group.where, screensPerPage)}`;
}

function list(title: string, groups: Group[], screensPerPage: Map<string, number>): string[] {
  if (groups.length === 0) {
    return [];
  }

  return [`### ${title}`, "", ...groups.map((group) => groupLine(group, screensPerPage)), ""];
}

const SCREENSHOTS_SHOWN = 4;

/** `--failures`: each failure with the screenshots of the loads it showed on. */
function failureLines(
  failures: Group[],
  {
    loads,
    out,
    screensPerPage,
  }: { loads: LoadReport[]; out: string; screensPerPage: Map<string, number> },
): string[] {
  return failures.flatMap((group) => {
    const shots = loads
      .filter((load) =>
        group.where.some((place) => place.page === load.path && place.screen === load.viewport),
      )
      .flatMap((load) => load.screenshots.map((screenshot) => relative(out, screenshot)));

    const more =
      shots.length > SCREENSHOTS_SHOWN ? ` and ${shots.length - SCREENSHOTS_SHOWN} more` : "";

    return [
      groupLine(group, screensPerPage),
      ...(shots.length > 0
        ? [`  Evidence: ${shots.slice(0, SCREENSHOTS_SHOWN).join(", ")}${more}`]
        : []),
    ];
  });
}

function loadRows(loads: LoadReport[], out: string): string[] {
  return [
    "| Page | Screen | TTFB | FCP | Shell words | Content | Blank at | LCP | Links live | Blocking | CLS | Main thread | Server CPU | SQL (ms) | KB (HTML/JS/all) | RSC KB | Prefetches | Skeleton shown | Paints (last) | Words | Before the action | Longest button | Walk (panels / actions tried / skipped) | Screenshots |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...loads.map((load) => {
      const kilobytes = [load.bytes.html, load.bytes.scripts, load.bytes.total].map((bytes) =>
        Math.round(bytes / KILOBYTE),
      );

      return `| ${[
        load.path,
        load.viewport,
        format(load.ttfbMs),
        format(load.fcpMs),
        load.shellWords ?? "–",
        format(load.contentMs),
        format(load.blankSeenMs),
        format(load.lcpMs),
        format(load.linksLiveMs),
        format(load.blockingMs),
        cumulativeLayoutShift(load.shifts).toFixed(CLS_DIGITS),
        format(load.mainThreadMs),
        format(load.serverCpuMs),
        load.database ? `${load.database.count} (${Math.round(load.database.ms)})` : "–",
        kilobytes.join("/"),
        Math.round(load.rscBytes / KILOBYTE),
        load.prefetches,
        load.skeletonSeenMs === null
          ? "–"
          : `${Math.round(load.skeletonSeenMs)}–${format(load.skeletonLastMs)}`,
        `${load.frames.length} (${format(load.frames.at(-1) ?? null)})`,
        `${load.words.words}${load.words.kind === "app" ? "" : ` (${load.words.kind})`}`,
        load.words.action === null
          ? "– (no main action)"
          : `${load.words.aboveAction} (to "${load.words.action}")`,
        load.words.longestButton === null ? "–" : `"${load.words.longestButton}"`,
        load.walk
          ? `${load.walk.panelsOpened} / ${load.walk.actionsTried} / ${load.walk.actionsSkipped}`
          : "not walked",
        load.screenshots.map((screenshot) => relative(out, screenshot)).join(", "),
      ].join(" | ")} |`;
    }),
  ];
}

function countKinds(navigation: NavigationReport): string {
  const kinds = Map.groupBy(navigation.requests, (request) => classifyRequest(request));
  return [...kinds].map(([kind, requests]) => `${kind} ×${requests.length}`).join(", ") || "none";
}

function navigationRows(navigations: NavigationReport[]): string[] {
  if (navigations.length === 0) {
    return [];
  }

  return [
    "## Navigations",
    "",
    "| From → to | Screen | Taps | Response | Destination frame | Content | From prefetch | Blank at | Skeleton at | Flashes | Requests after the tap |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...navigations.map(
      (navigation) =>
        `| ${navigation.from} → ${navigation.to} | ${navigation.viewport} | ${navigation.mode}${navigation.fullLoad ? " (reloaded)" : ""} | ${format(navigation.responseMs)} | ${format(navigation.commitMs)} | ${format(navigation.contentMs)} | ${navigation.usedPrefetch ? "yes" : "no"} | ${format(navigation.blankSeenMs)} | ${format(navigation.skeletonSeenMs)} | ${navigation.flashes} | ${countKinds(navigation)} |`,
    ),
    "",
  ];
}

export function renderReport({
  extra,
  header,
  loads,
  navigations,
  out,
  sections,
  sheets,
}: {
  extra: { findings: Finding[]; place: Place }[];
  header: string[];
  loads: LoadReport[];
  navigations: NavigationReport[];
  out: string;
  sections: string[];
  sheets: string[];
}) {
  const groups = groupFindings([
    ...extra,
    ...loads.map((load) => ({
      findings: load.findings,
      place: { page: load.path, screen: load.viewport },
    })),
    ...navigations.map((navigation) => ({
      findings: navigation.findings,
      place: { page: `${navigation.from} → ${navigation.to}`, screen: navigation.viewport },
    })),
  ]);

  const screensPerPage = new Map([
    ...[...Map.groupBy(loads, (load) => load.path)].map(
      ([page, here]) => [page, here.length] as const,
    ),
    ...[...Map.groupBy(navigations, (navigation) => `${navigation.from} → ${navigation.to}`)].map(
      ([page, here]) => [page, here.length] as const,
    ),
  ]);

  const failures = groups.filter((group) => group.level === "fail");
  const warnings = groups.filter((group) => group.level === "warn" && !isCraftLead(group.check));
  const craft = groups.filter((group) => isCraftLead(group.check));

  const markdown = [
    "# Page verification",
    "",
    ...header.map((line) => `- ${line}`),
    "",
    `## ${failures.length} failing, ${warnings.length} to look at and ${craft.length} craft leads`,
    "",
    `Each is listed once with every screen it showed on, across ${loads.length} loads${navigations.length > 0 ? ` and ${navigations.length} navigations` : ""}.`,
    "",
    "Contact sheets, to look at first: every screen in each scheme, and every paint of each load.",
    "",
    ...sheets.map((sheet) => `- ${relative(out, sheet)}`),
    "",
    ...list("Failing", failures, screensPerPage),
    ...list("Look at", warnings, screensPerPage),
    ...list("Craft leads", craft, screensPerPage),
    "## Loads",
    "",
    ...loadRows(loads, out),
    "",
    ...navigationRows(navigations),
    ...sections,
    `**Words** are the main region's. **Before the action** counts text elements (an element with its own text, not inside another counted one) before the main action. For an on-screen pinned action, it counts from the title to the end of the first main block (or main itself when its first child is the title), excluding bottom bars; otherwise it counts between the title (the main region's first \`h1\`, or its start) and the main action (the drawn \`data-enter\` control after it). A button is drawn with \`buttonVariants\` and doesn't look like a link. They're leads from zoonk-design's Words budget, not failures: over ${WORD_BUDGET.aboveAction} text elements before the action, over ${WORD_BUDGET.decisionWords} words on a page with a main action, a label over ${WORD_BUDGET.buttonWords} words, and with a baseline words up by more than ${WORD_BUDGET.growth * PERCENT}%. The budget is for the product's own screens: long-form pages (a lesson, the legal pages) skip the word and text-element leads, and marketing pages (the landing page, the catalog, pricing, shared links, the blog) skip all three; their counts still show, and with a baseline so does the change.`,
    "",
    "Each craft lead carries its rule's id and name from zoonk-design's craft reference (`references/craft.md`), the element and its numbers: open the screenshot at that element, then fix it or say which deliberate choice it is. Craft is measured once per screen, at rest after load, in the first color scheme.",
    "",
    "Paints are the screencast's frames after the navigation started, in the first color scheme, saved beside the screenshots in each screen's `-frames` folder and named by their time. More than a couple after the first paint, or a late last one, means the page changed after it appeared: a flash, a swap, a late image or an animation. Open them to see which.",
  ].join("\n");

  return {
    failing: failureLines(failures, { loads, out, screensPerPage }),
    failures: failures.length,
    markdown,
  };
}

/** What the CLI prints: the whole report, or with `--failures` only what failed and where its evidence is. */
export function printedReport({
  alignment,
  failuresOnly,
  out,
  report,
}: {
  alignment: AlignmentFinding[];
  failuresOnly: boolean;
  out: string;
  report: ReturnType<typeof renderReport>;
}): string {
  const path = `Report: ${join(out, "report.md")}`;

  if (!failuresOnly) {
    return `\n${report.markdown}\n\n${path}`;
  }

  return [
    "",
    report.failures > 0 ? `## ${report.failures} failing` : "No page check failed.",
    "",
    `Evidence paths are inside ${out}.`,
    "",
    ...report.failing,
    "",
    ...alignmentLines(
      alignment.filter((finding) => finding.level === "fail" || finding.level === "not-measured"),
    ),
    path,
  ].join("\n");
}
