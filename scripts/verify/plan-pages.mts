import { dirname, posix } from "node:path";
import { ruleId } from "./diff-audit.mts";
import { type PlanInput, type PlanQuestion, type PlannedCheck } from "./plan-check.mts";

const APP_FILE = /^apps\/(?<app>admin|api|main|people|sites)\/src\/app\/(?<rest>.+)$/u;

const SCREEN =
  /^(?:apps\/(?:admin|api|main|people|sites)\/src\/|packages\/(?:editor|learn|learner-web|player|ui)\/src\/)(?!.*\.test\.).*\.(?:tsx|css)$/u;

const SHARED_SCREEN =
  /^(?:packages\/(?:editor|learn|learner-web|player|ui)\/src|apps\/main\/src\/(?:components|lib))\//u;

const WEB_LEARNER =
  /^(?:apps\/main\/src|packages\/(?:editor|learn|learner-web|player|ui)\/src)\/(?!.*\.test\.)/u;

const COPY = /(?:\/messages\/[\w-]+\.po|\.xcstrings|\/res\/values[\w-]*\/strings[\w-]*\.xml)$/u;
const PROMPT = /^packages\/ai\/src\/tasks\/.*(?:prompt|\.md$)/u;

const RUNTIME_SOURCE =
  /^(?:apps|packages)\/[^/]+\/src\/(?!.*\.test\.)(?!.*_test-utils).*\.[cm]?[jt]sx?$/u;

const ENTRY_POINT =
  /(?:\/route\.ts$|(?:^|\/)actions?\.ts$|^packages\/(?:editor|learner-web)\/src\/(?:api\/|.*-actions?\.ts$)|^packages\/auth\/src\/)/u;

const ROUTE_SHAPE = /(?:^|\/)(?:layout|loading|page|template)\.tsx$/u;
const SCHEMA = /^packages\/db\/src\/tables\/.*\.ts$/u;
const MIGRATION = /^packages\/db\/src\/migrations\/.*\.sql$/u;
const PAGES_PER_LAYOUT = 3;

/** The public site's words, type and layout: where a line breaks there differs by language and by width. */
const PUBLIC_SITE =
  /^apps\/main\/(?:messages\/[\w-]+\.po$|src\/(?:components\/(?:catalog-site|marketing|pricing|public|tools)|lib\/public|app\/\[lang\]\/(?:\(home\)|\(courses\)|features|solutions|pricing))\/(?!.*\.test\.).*\.(?:tsx?|css)$)/u;

const NATIVE_SCREEN =
  /^apps\/(?:apple\/Zoonk(?:Shared|School)?|android\/(?:app|core|feature))\/.*\.(?:swift|kt|xml|xcstrings)$/u;

const SPEED = new Set(
  [
    "Cache expiry",
    "Cached work",
    "Client component",
    "Data fetched in the browser",
    "List read",
    "Loading state",
    "Work per item",
  ].map((name) => ruleId(name)),
);

const MEMORY = new Set(["Effect", "Timer or listener"].map((name) => ruleId(name)));

/** Folders whose value the visitor's language or the page's own address gives. */
const ADDRESSED = new Set(["[address]", "[host]", "[lang]"]);

function urlOf(folder: string): string {
  const segments = folder
    .split("/")
    .filter((segment) => segment && !ADDRESSED.has(segment) && !/^\(.*\)$/u.test(segment))
    .filter((segment) => !segment.startsWith("@"))
    .map((segment) => segment.replace(/^\[{1,2}(?:\.{3})?(?<name>[^\]]+)\]{1,2}$/u, "<$<name>>"));

  return `/${segments.join("/")}`;
}

/** The pages a changed file under an app's `src/app` belongs to: its folder's page, or the nearest one above. */
export function pagesOf(path: string, tracked: string[]): { app: string; urls: string[] } | null {
  const match = APP_FILE.exec(path)?.groups;

  if (!match?.app || !match.rest) {
    return null;
  }

  const root = `apps/${match.app}/src/app`;
  const pages = tracked.filter((file) => file.startsWith(`${root}/`) && file.endsWith("/page.tsx"));
  const folders = pages.map((page) => posix.relative(root, dirname(page)));

  if (path.endsWith("/layout.tsx")) {
    const own = posix.relative(root, dirname(path));

    const below = folders.filter(
      (folder) => own === "" || folder === own || folder.startsWith(`${own}/`),
    );

    if (below.length > 0) {
      return {
        app: match.app,
        urls: below.slice(0, PAGES_PER_LAYOUT).map((folder) => urlOf(folder)),
      };
    }
  }

  let folder = posix.relative(root, dirname(path));

  while (!folders.includes(folder) && folder !== ".") {
    folder = posix.dirname(folder);
  }

  return folders.includes(folder) ? { app: match.app, urls: [urlOf(folder)] } : null;
}

function pageCommand(app: string, urls: string[], flags: string[]): string {
  return [
    "pnpm verify:pages",
    ...(app === "main" ? [] : [`--app ${app}`]),
    "--email <persona>@zoonk.test --press",
    ...flags,
    ...urls,
  ].join(" ");
}

function pageFlags(input: PlanInput, paths: string[]): string[] {
  const ids = new Set(input.flags.map((flag) => ruleId(flag.rule.name)));

  const speed =
    paths.some((path) => ROUTE_SHAPE.test(path)) || [...ids].some((id) => SPEED.has(id));

  const security = input.flags.some((flag) => flag.rule.role === "security");

  return [
    ...(speed ? ["--throttle --nav --baseline <a run saved before the change>"] : []),
    ...([...ids].some((id) => MEMORY.has(id)) ? ["--soak 10"] : []),
    ...(security ? ["--intruder <another persona>@zoonk.test"] : []),
  ];
}

export function pageChecks(input: PlanInput, paths: string[]): PlannedCheck[] {
  const byApp = new Map<string, Set<string>>();

  for (const found of paths.flatMap((path) => pagesOf(path, input.tracked) ?? [])) {
    byApp.set(found.app, new Set([...(byApp.get(found.app) ?? []), ...found.urls]));
  }

  const flags = pageFlags(input, paths);
  const runtime = paths.some((path) => RUNTIME_SOURCE.test(path));

  const entry =
    paths.some((path) => ENTRY_POINT.test(path)) ||
    input.flags.some((flag) => flag.rule.role === "security");

  return [
    ...(runtime
      ? [
          {
            command:
              "pnpm start, then do what the change is for: click it, submit it, reload, come back as the same learner",
            evidence: "what you did and what it showed, with screenshot paths",
            id: "use",
            kind: "step" as const,
            needs: [
              "`pnpm start` serving this checkout",
              "a persona copy from `pnpm dev:persona` for signed-in work",
            ],
            stage: "ready" as const,
            why: "runtime code changed; checks don't show it working",
          },
        ]
      : []),
    ...[...byApp].map(([app, urls]) => ({
      command: pageCommand(app, [...urls], flags),
      evidence:
        "the report path, each failure and what changed for it; screens.png and paints.png opened",
      id: `pages:${app}`,
      kind: "command" as const,
      needs: [
        "`pnpm start` serving this checkout",
        "a persona copy from `pnpm dev:persona` (shared seed personas are read-only); drop `--email` for a page anyone can open",
        ...(flags.some((flag) => flag.startsWith("--throttle"))
          ? ["a run of the same paths saved before the change, for `--baseline`"]
          : []),
      ],
      stage: "ready" as const,
      why: "pages the changed route files belong to; `<name>` is a value to fill",
    })),
    ...(paths.some((path) => PUBLIC_SITE.test(path))
      ? [
          {
            command: "pnpm verify:widths",
            evidence: "its last line, and what changed for each fault it printed",
            id: "widths",
            kind: "command" as const,
            needs: ["`pnpm start` serving this checkout"],
            stage: "ready" as const,
            why: "the public site's words or layout changed: every public page in every language, at every width from a small phone to a wide screen",
          },
        ]
      : []),
    ...(entry
      ? [
          {
            command:
              "attack each new or changed entry point (.agents/skills/verify/references/attack.md); then one security review on the branch (.agents/skills/verify/references/security.md)",
            evidence:
              "what each attack sent and what it caused; the review's findings and what you did",
            id: "attack",
            kind: "step" as const,
            needs: ["`pnpm start` serving this checkout"],
            stage: "ready" as const,
            why: "an entry point, auth, a model call or a dependency changed",
          },
        ]
      : []),
  ];
}

export function learnerPathQuestions(input: PlanInput, paths: string[]): PlanQuestion[] {
  const screens = paths.filter((path) => SCREEN.test(path) || COPY.test(path) || PROMPT.test(path));
  const shared = paths.filter((path) => SHARED_SCREEN.test(path) && SCREEN.test(path));
  const web = paths.filter((path) => WEB_LEARNER.test(path));

  const nativePaths = paths.filter((path) => NATIVE_SCREEN.test(path));

  const native = nativePaths.length > 0;
  const runtime = paths.filter((path) => RUNTIME_SOURCE.test(path));
  const flags = pageFlags(input, paths);

  return [
    ...(screens.length > 0
      ? [
          {
            id: "learner-sees",
            ifYes:
              "measure every screen it shows with `pnpm verify:pages --press`, reach its states with `pnpm verify:scenarios`, walk it as personas (zoonk-persona-walkthrough), picture every screen it touches (verify step 7) and get one UX review",
            paths: screens,
            question:
              "Does this change alter what a learner sees or reads: a screen, copy, a flow, a wait, an error, or AI output?",
          },
        ]
      : []),
    ...(shared.length > 0
      ? [
          {
            id: "shared-screens",
            ifYes: `measure each one: ${pageCommand("main", ["<path>..."], flags)}`,
            paths: shared,
            question: "Which screens render these shared pieces? A path alone can't tell.",
          },
        ]
      : []),
    ...(web.length > 0 && !native
      ? [
          {
            id: "native-parity",
            ifYes:
              "make the same change in the Apple and Android apps in this task, or name the platform you couldn't change (root AGENTS.md)",
            paths: web,
            question: "Does this change what a learner sees or does in Main?",
          },
        ]
      : []),
    ...(native
      ? [
          {
            id: "native-device",
            ifYes:
              "use it in the simulator or emulator, and capture its layout only when it visibly alters a screen (.agents/skills/verify/references/apple-layout-capture.md, .agents/skills/verify/references/android-renders.md#layout-capture); for data loading, stores, navigation or long-lived state, measure it too (.agents/skills/verify/references/apple.md, .agents/skills/verify/references/android.md)",
            paths: nativePaths,
            question: "Does the native change alter a screen, its layout or device behavior?",
          },
        ]
      : []),
    ...(paths.some((path) => SCHEMA.test(path)) && !paths.some((path) => MIGRATION.test(path))
      ? [
          {
            id: "migration",
            ifYes: "generate its migration and commit it with the schema (packages/db/AGENTS.md)",
            paths: paths.filter((path) => SCHEMA.test(path)),
            question: "The schema changed and no migration did: does the database change?",
          },
        ]
      : []),
    ...(runtime.length > 0
      ? [
          {
            id: "cross-model-review",
            ifYes:
              "one adversarial review from the other model family before the PR is marked ready (.agents/guides/cross-model-review.md)",
            paths: runtime,
            question: "Is this more than a small, obvious fix?",
          },
        ]
      : []),
  ];
}
