import { PROJECTS } from "./config.mts";

export type PreviewApp = (typeof PROJECTS)[number]["app"] | "blog";

const PREVIEW_APPS: readonly PreviewApp[] = [...PROJECTS.map(({ app }) => app), "blog"];

/** People sign in on the API and open everything from Main, so only the blog works without them. */
const NEEDED_BY_THE_REST = new Set<PreviewApp>(["api", "main"]);

function isPreviewApp(name: string): name is PreviewApp {
  return PREVIEW_APPS.some((app) => app === name);
}

/** Brands leads to a company's page, which is on Sites. */
const OPENED_BY_BRANDS: PreviewApp = "sites";

function withNeededApps(asked: ReadonlySet<PreviewApp>): PreviewApp[] {
  const needsApps = [...asked].some((app) => app !== "blog");

  return PREVIEW_APPS.filter(
    (app) =>
      asked.has(app) ||
      (needsApps && NEEDED_BY_THE_REST.has(app)) ||
      (app === OPENED_BY_BRANDS && asked.has("brands")),
  );
}

/** The apps somebody opens to try these files. Code every app shares is tried on Main. */
export function listChangedApps(files: readonly string[]): PreviewApp[] {
  const changed = PREVIEW_APPS.filter((app) =>
    files.some((file) => file.startsWith(`apps/${app}/`)),
  );

  const isShared = files.some((file) => file.startsWith("packages/"));
  return withNeededApps(new Set([...changed, ...(isShared ? (["main"] as const) : [])]));
}

/** "admin, main" as typed, in the order apps deploy; without a list, the apps people learn on. */
export function parsePreviewApps(list = ""): PreviewApp[] {
  const names = list.split(",").map((name) => name.trim());
  const asked = names.filter((name) => name !== "");
  const unknown = asked.filter((name) => !isPreviewApp(name));

  if (unknown.length > 0) {
    throw new Error(`No preview of ${unknown.join(", ")}: choose from ${PREVIEW_APPS.join(", ")}`);
  }

  return withNeededApps(
    asked.length > 0 ? new Set(asked.filter((name) => isPreviewApp(name))) : NEEDED_BY_THE_REST,
  );
}

/** The apps this run of pr-preview.yml was asked for. */
export function getPreviewApps(): PreviewApp[] {
  return parsePreviewApps(process.env.PREVIEW_APPS);
}
