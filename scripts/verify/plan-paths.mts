import { CODE, type PlanInput, type PlannedCheck, check, shellQuote } from "./plan-check.mts";

const INSTALLS = /(?:^|\/)(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/u;
const KNIP = /^knip\.jsonc?$/u;
const MODULE_LINK = /^(?:import|export)\b|\bfrom\s+["']/u;

const APP_RUNTIME =
  /^apps\/(?<app>[^/]+)\/(?:next\.config\.[cm]?[jt]s|vercel\.json|tsconfig\.json|package\.json|src\/(?:instrumentation[\w-]*|proxy)\.ts)$/u;

const NEXT_VERSION = /^\s*["']?next["']?\s*:/u;

const TRANSLATED =
  /\bt\(|\buse(?:Extracted|Translations)\(|\bgetExtracted\(|\bString\(localized:|\bstringResource\(|\bR\.string\./u;

const CATALOG = /(?:\/messages\/[\w-]+\.po|\.xcstrings|\/res\/values[\w-]*\/strings[\w-]*\.xml)$/u;
const SCHEMA = /^packages\/db\/src\/prisma\/.*\.prisma$/u;
const MIGRATION = /^packages\/db\/src\/prisma\/migrations\/.*\.sql$/u;
const CONTRACT = /^apps\/api\/src\/(?:lib\/openapi\/|app\/.*\/route\.ts$)/u;

export function pathChecks(input: PlanInput, changed: string[]): PlannedCheck[] {
  const added = input.files.flatMap((file) =>
    file.added.map(({ text }) => ({ path: file.path, text })),
  );

  const created = input.files.filter((file) => file.created).map((file) => file.path);
  const appDirs = new Set(changed.flatMap((path) => APP_RUNTIME.exec(path)?.groups?.app ?? []));

  const apps = input.workspaces
    .filter(
      ({ dir, scripts }) => appDirs.has(dir.replace(/^apps\//u, "")) && scripts.includes("build"),
    )
    .map(({ name }) => name);

  const installs = changed.filter((path) => INSTALLS.test(path));

  const moduleChange =
    installs.length > 0 ||
    changed.some((path) => KNIP.test(path)) ||
    [...created, ...input.deleted].some((path) => CODE.test(path)) ||
    added.some(({ path, text }) => CODE.test(path) && /^export\b/u.test(text)) ||
    input.files.some(
      ({ path, removed }) => CODE.test(path) && removed.some((text) => MODULE_LINK.test(text)),
    );

  return [
    ...(moduleChange
      ? [
          check(
            "knip",
            "pnpm knip",
            "a file, an import, an export or a dependency was added or removed",
          ),
        ]
      : []),
    ...(installs.some((path) => path.startsWith("pnpm-"))
      ? [
          check(
            "audit",
            "pnpm audit --audit-level high",
            "the lockfile or the install policy changed",
            {
              evidence:
                "no high or critical advisory added by this change; pre-existing advisories wait for the weekly dependency update and get no GitHub issue",
            },
          ),
        ]
      : []),
    ...(added.some(({ path, text }) => INSTALLS.test(path) && NEXT_VERSION.test(text))
      ? [
          check(
            "agent-rules-sync",
            "pnpm agent-rules:sync",
            "the Next.js version changed: it rewrites the block Next.js writes into each app's AGENTS.md",
            { evidence: "the rewritten AGENTS.md blocks committed" },
          ),
        ]
      : []),
    ...apps.map((app) =>
      check(
        `build:${app}`,
        `pnpm build --filter=${app}`,
        "the app's runtime or build setup changed",
        { needs: ["`.env` files, or prefix `VERCEL_ENV=development` as `pnpm start` does"] },
      ),
    ),
    ...(changed.some((path) => SCHEMA.test(path) || MIGRATION.test(path))
      ? [
          check("db-generate", "pnpm db:generate", "the Prisma schema or a migration changed", {
            evidence: "the generated migration committed with the schema",
          }),
        ]
      : []),
    ...(changed.some((path) => CONTRACT.test(path))
      ? [
          check(
            "openapi",
            "pnpm openapi:generate && pnpm openapi:check",
            "an API route or the OpenAPI document changed",
            { evidence: "the regenerated Apple and Android contracts committed" },
          ),
        ]
      : []),
    ...e2eChecks(input.files.map((file) => file.path)),
    ...nativeChecks(changed),
    ...translationChecks(input, changed, added),
  ];
}

function e2eChecks(paths: string[]): PlannedCheck[] {
  return (["main", "api"] as const).flatMap((app) => {
    const specs = paths.filter(
      (path) => path.startsWith(`apps/${app}/e2e/`) && /\.(?:spec|test)\.ts$/u.test(path),
    );

    return specs.length > 0
      ? [
          check(
            `e2e:${app}`,
            `pnpm e2e:${app} ${specs.map((path) => shellQuote(path.slice(`apps/${app}/`.length))).join(" ")}`,
            "E2E specs changed",
            {
              evidence: "passed and failed counts",
              needs: [
                "the checkout's E2E database (`pnpm worktree:setup` in a worktree); one E2E command per checkout at a time",
              ],
            },
          ),
        ]
      : [];
  });
}

/** A contract change reaches both apps through the clients `openapi:generate` writes. */
function nativeChecks(paths: string[]): PlannedCheck[] {
  const built = paths.filter((path) => !/\.mdx?$/u.test(path));
  const contract = paths.some((path) => CONTRACT.test(path));
  const android = contract || built.some((path) => path.startsWith("apps/android/"));
  const apple = contract || built.some((path) => path.startsWith("apps/apple/"));

  const appleScreens = paths.some((path) =>
    /^apps\/apple\/Zoonk(?:Tests)?\/.*\.swift$/u.test(path),
  );

  const changed = (app: string) =>
    contract ? "the API contract changed" : `the ${app} app changed`;

  return [
    ...(android
      ? [
          check("android:check", "pnpm android:check", changed("Android")),
          check(
            "android:build",
            "make -C apps/android build",
            "pull requests already run Android's release lint, while the Release build (R8) runs on GitHub only after merge or via `gh workflow run android.yml --ref <branch>`",
            { stage: "ready" },
          ),
        ]
      : []),
    ...(apple
      ? [
          check(
            "apple:check",
            "pnpm apple:check",
            `${changed("Apple")}: formatting, translations, String Catalogs and the Mac unit tests`,
            { needs: ["Xcode"] },
          ),
        ]
      : []),
    ...(appleScreens
      ? [
          check(
            "apple:iphone",
            "make -C apps/apple test",
            "the tests that read a screen as VoiceOver does (a board keeping its place, what a page says) skip on Mac, and no check on GitHub runs them",
            {
              needs: ["Xcode", "a free iPhone simulator, which `make test` leases"],
              stage: "ready",
            },
          ),
        ]
      : []),
  ];
}

function translationChecks(
  input: PlanInput,
  paths: string[],
  added: { path: string; text: string }[],
): PlannedCheck[] {
  const copy = new Set([
    ...paths.filter((path) => CATALOG.test(path)),
    ...added.filter(({ text }) => TRANSLATED.test(text)).map(({ path }) => path),
  ]);

  return input.workspaces
    .filter((workspace) => workspace.scripts.includes("i18n:lint"))
    .filter((workspace) => [...copy].some((path) => path.startsWith(`${workspace.dir}/`)))
    .map((workspace) =>
      check(
        `i18n:${workspace.name}`,
        `pnpm --filter ${workspace.name} i18n && pnpm --filter ${workspace.name} i18n:lint`,
        "its copy or catalog changed; run once the English is final, or only `i18n:extract` when strings only moved",
        { evidence: "the filled catalogs committed and i18n:lint passing" },
      ),
    );
}
