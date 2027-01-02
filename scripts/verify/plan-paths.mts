import { type PlanInput, type PlannedCheck, check, shellQuote } from "./plan-check.mts";

const APP_RUNTIME =
  /^apps\/(?<app>[^/]+)\/(?:next\.config\.[cm]?[jt]s|vercel\.json|tsconfig\.json|package\.json|src\/(?:instrumentation[\w-]*|proxy)\.ts)$/u;

const TRANSLATED =
  /\bt\(|\buse(?:Extracted|Translations)\(|\bgetExtracted\(|\bString\(localized:|\bstringResource\(|\bR\.string\./u;

const CATALOG = /(?:\/messages\/[\w-]+\.po|\.xcstrings|\/res\/values[\w-]*\/strings[\w-]*\.xml)$/u;
const CONTRACT = /^apps\/api\/(?:contract\/|src\/lib\/openapi\/|src\/app\/.*\/route\.ts$)/u;

export function pathChecks(input: PlanInput, changed: string[]): PlannedCheck[] {
  const added = input.files.flatMap((file) =>
    file.added.map(({ text }) => ({ path: file.path, text })),
  );

  const appDirs = new Set(changed.flatMap((path) => APP_RUNTIME.exec(path)?.groups?.app ?? []));

  const apps = input.workspaces
    .filter(
      ({ dir, scripts }) => appDirs.has(dir.replace(/^apps\//u, "")) && scripts.includes("build"),
    )
    .map(({ name }) => name);

  return [
    ...apps.map((app) =>
      check(
        `build:${app}`,
        `pnpm build --filter=${app}`,
        "the app's runtime or build setup changed",
        { needs: ["`.env` files, or prefix `VERCEL_ENV=development` as `pnpm start` does"] },
      ),
    ),
    ...e2eChecks(input.files.map((file) => file.path)),
    ...nativeChecks(changed),
    ...translationChecks(input, changed, added),
  ];
}

function e2eChecks(paths: string[]): PlannedCheck[] {
  return (["main", "api", "people", "sites"] as const).flatMap((app) => {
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

/** A contract change reaches both apps through the clients their builds generate from it. */
function nativeChecks(paths: string[]): PlannedCheck[] {
  const built = paths.filter((path) => !/\.mdx?$/u.test(path));
  const contract = paths.some((path) => CONTRACT.test(path));
  const android = contract || built.some((path) => path.startsWith("apps/android/"));
  const apple = contract || built.some((path) => path.startsWith("apps/apple/"));

  const appleScreens = paths.some((path) =>
    /^apps\/apple\/Zoonk(?:School|Shared|Tests)?\/.*\.swift$/u.test(path),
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
            "the tests that read a screen as VoiceOver does (a board keeping its place, what a page says) skip on Mac, and no check on a pull request runs them",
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

  // The native apps' translations live in the shared package.
  const owners = [...copy].map((path) =>
    path.replace(/^apps\/(?:android|apple)\//u, "packages/i18n/"),
  );

  return input.workspaces
    .filter((workspace) => workspace.scripts.includes("i18n:lint"))
    .filter((workspace) => owners.some((path) => path.startsWith(`${workspace.dir}/`)))
    .map((workspace) =>
      check(
        `i18n:${workspace.name}`,
        `pnpm --filter ${workspace.name} i18n`,
        "its copy or catalog changed; run once the English is final, or only `i18n:extract` when strings only moved",
        { evidence: "the filled catalogs committed", stage: "ready" },
      ),
    );
}
