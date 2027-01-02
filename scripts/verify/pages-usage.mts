import { type ParseArgsConfig } from "node:util";
import { SCHEMES, VIEWPORT_NAMES } from "./viewports.mts";

export const PAGE_OPTIONS = {
  app: { default: "main", type: "string" },
  baseline: { type: "string" },
  checkout: { type: "string" },
  early: { default: false, type: "boolean" },
  email: { type: "string" },
  failures: { default: false, type: "boolean" },
  help: { default: false, short: "h", type: "boolean" },
  intruder: { type: "string" },
  "local-storage": { multiple: true, type: "string" },
  nav: { default: false, type: "boolean" },
  "no-prefetch": { default: false, type: "boolean" },
  out: { type: "string" },
  press: { default: false, type: "boolean" },
  queries: { type: "string" },
  roles: { default: false, type: "boolean" },
  schemes: { default: SCHEMES.join(","), type: "string" },
  soak: { type: "string" },
  throttle: { default: false, type: "boolean" },
  url: { type: "string" },
  viewports: { default: VIEWPORT_NAMES.join(","), type: "string" },
} as const satisfies ParseArgsConfig["options"];

export const USAGE = `Usage: pnpm verify:pages [path...] [options]

Loads each path of this checkout's app (/ when none is named) fresh on
${VIEWPORT_NAMES.join(", ")}
(the first three with touch), in each color scheme, waits until it stops changing, measures it and
writes a report. Alignment is also judged at the widths between those sizes, in a second window resized
through them (pnpm verify:widths makes only that pass, on many pages at once). Exits 1 when a check or the alignment verdict fails. Speed, late changes and
prefetching are judged only on a production build (pnpm start).

Who, and which app
  --email <address>       sign in as this learner, with the newest code the dev mailbox received
  --intruder <address>    also open every path as this other learner; with --email every path is also
                          opened signed out, and neither may receive the learner's email, id or name
  --app <name>            main by default, or api or admin, signed in at that app's own auth routes, or
                          sites, at the seeded company, people, at an invented person's page, or schools. Start
                          Schools with pnpm start schools api.
                          For Schools use --email grace@zoonk.test, student:Ava-Moss or family:Jill-Moss.
                          Use --intruder sandra@zoonk.test for a viewer at a different school.
  --url <url>             the app's URL; this checkout's Portless URL by default
  --checkout <dir>        measure another checkout's running app, with its build's action names and
                          type scale, by this checkout's scripts
  --local-storage <n=v>   a value the page keeps on the device, set before every load; repeatable

What else to measure
  --throttle              a mid-range phone on slow 4G (4x CPU, 150 ms, 1.6 Mbps), as Lighthouse's
                          mobile run
  --nav                   load the first path, then tap the visible link to each next path in order,
                          on the phone and the laptop; navigations/paints.png shows every paint per tap
  --no-prefetch           with --nav, block the next pages' prefetches, so each tap waits on the network
  --early                 with --nav, tap right after a cold load shows content, before its code is ready
  --press                 press every control that stays on the page, on a phone, a tablet and a laptop,
                          with every write aborted; fails on what a press moves or draws over text,
                          and pictures every sheet, dialog and menu a button or a menu row opens
  --baseline <dir>        compare each page's medians (LCP, FCP, blocking, CLS, server CPU, JS) and
                          words with an earlier run's folder, show its screenshots beside the new ones,
                          and list what a learner can read on one side only
  --soak <laps>           walk the paths that many times in one tab, by their links, and compare heap,
                          DOM nodes, listeners and server memory after the first lap and the last
  --queries <file>        read the statements a server started with ZOONK_QUERY_LOG=<file> logged (SQL,
                          time and rows, never parameters); render each page once on its own and check
                          each read's plan for filters no index serves
  --roles                 save crops and one comparison sheet per shared role and viewport under roles/

Narrow the run, and what it prints
  --viewports <list>      every screen by default (${VIEWPORT_NAMES.join(", ")})
  --schemes <list>        ${SCHEMES.join(", ")} by default
  --failures              print only what failed, with its screenshots and the alignment failures;
                          report.md still holds everything
  --out <dir>             tmp/verify/<time> by default

What it writes in --out
  report.md               findings grouped across screens (Failing, Look at, Craft leads), the
                          contact sheets, then a row per load and per navigation
  report.json             everything measured, every request included
  alignment.json          the shared pieces' relationships; the last printed line is their verdict
  <page>/screens.png      every screen in each scheme
  <page>/paints.png       every paint of each load, by its time in ms
  <page>/opened.png       with --press, everything a press opened, to look at
  <page>/<screen>-frames/ each load's paints; a full-page screenshot draws fixed bars where the
                          viewport ended`;
