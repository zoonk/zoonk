import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import UNLISTED_ROUTE from "../../apps/main/src/data/catalog/catalog-placeholder.json" with { type: "json" };
import {
  type SitemapResource,
  getSitemapPageIds,
} from "../../apps/main/src/data/sitemaps/sitemap-page-ids.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { PAGE_SHARE_CARDS, getPageShareCardPaths } from "./page-share-cards.mts";

const run = promisify(execFile);
const script = resolve(import.meta.dirname, "check-static-routes.mts");

export async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "zoonk-perf-gate-"));
  const dist = join(root, ".next-e2e");
  const app = join(root, "app");

  await Promise.all([
    mkdir(join(dist, "server/app"), { recursive: true }),
    mkdir(join(app, "[lang]/(public)"), { recursive: true }),
  ]);

  await Promise.all([
    writeFile(join(app, "[lang]/(public)/page.tsx"), "export const ensureStatic = 'navigation';"),
    ...SUPPORTED_LOCALES.flatMap((locale) => [
      writeFile(join(dist, `server/app/${locale}.html`), "<h1>Title</h1>"),
      writeFile(
        join(dist, `server/app/${locale}.meta`),
        JSON.stringify({ headers: {}, status: 200 }),
      ),
    ]),
  ]);

  const sitemaps: SitemapResource[] = ["courses", "library-chapters", "library-lessons"];

  const metadata: [source: string, paths: string[]][] = [
    ["/robots.txt", ["/robots.txt"]],
    ["/sitemap.xml", ["/sitemap.xml"]],
    ...sitemaps.map((resource): [string, string[]] => [
      `/sitemaps/${resource}/sitemap/[__metadata_id__]`,
      getSitemapPageIds(resource).map((id) => `/sitemaps/${resource}/sitemap/${id}.xml`),
    ]),
    ["/[lang]/share-card", SUPPORTED_LOCALES.map((locale) => `/${locale}/share-card`)],
    [PAGE_SHARE_CARDS, getPageShareCardPaths()],
  ];

  const routes = Object.fromEntries(
    metadata.flatMap(([source, paths]) =>
      paths.map((path) => [
        path,
        {
          compute: "static",
          renderingMode: "STATIC",
          response: "complete",
          routeType: "route",
          srcRoute: source,
        },
      ]),
    ),
  );

  await Promise.all(
    Object.keys(routes).map(async (path) => {
      const body = join(dist, "server/app", `${path.slice(1)}.body`);
      await mkdir(join(body, ".."), { recursive: true });
      await writeFile(body, "metadata");

      await writeFile(
        body.replace(/\.body$/u, ".meta"),
        JSON.stringify({ headers: {}, status: 200 }),
      );
    }),
  );

  const manifest: { routes: Record<string, object>; dynamicRoutes: Record<string, object> } = {
    dynamicRoutes: {},
    routes: {
      ...routes,
      ...Object.fromEntries(
        SUPPORTED_LOCALES.map((locale) => [
          `/${locale}`,
          {
            compute: "static",
            renderingMode: "STATIC",
            response: "complete",
            routeType: "page",
            srcRoute: "/[lang]",
          },
        ]),
      ),
    },
  };

  await writeFile(join(dist, "prerender-manifest.json"), JSON.stringify(manifest));
  return { app, dist, manifest, root };
}

export async function check(data: Awaited<ReturnType<typeof fixture>>) {
  return run(process.execPath, [script, "--dist", data.dist, "--app", data.app]);
}

export async function catalogFixture(suffix = "") {
  const data = await fixture();
  const directory = `[lang]/(catalog)/b/[brandSlug]/c/[courseSlug]${suffix}`;
  const source = `/${directory.replace("(catalog)/", "")}`;
  const values = new Map(Object.entries(UNLISTED_ROUTE));

  const path = source
    .replace("[lang]", "en")
    .replaceAll(/\[(?<name>\w+)\]/gu, (_segment, name: string) => values.get(name) ?? "");

  const artifact = join(data.dist, "server/app", path.slice(1));
  await mkdir(join(data.app, directory), { recursive: true });
  await mkdir(join(artifact, ".."), { recursive: true });

  await writeFile(
    join(data.app, directory, "page.tsx"),
    "export const ensureStatic = 'navigation';",
  );

  await writeFile(`${artifact}.html`, "<h1>We couldn't find this page</h1>");
  await writeFile(`${artifact}.meta`, JSON.stringify({ headers: {}, status: 404 }));

  data.manifest.routes[path] = {
    _isEnsureStaticPage: true,
    compute: "static",
    renderingMode: "PARTIALLY_STATIC",
    response: "initial",
    routeType: "page",
    srcRoute: source,
  };

  await writeFile(join(data.dist, "prerender-manifest.json"), JSON.stringify(data.manifest));
  return { ...data, artifact, path, source };
}
