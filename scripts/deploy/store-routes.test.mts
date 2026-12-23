import { describe, expect, it } from "vitest";
import { type Files } from "./store-git.mts";
import { losesRoutes, lostAddresses, readWebRoutes } from "./store-routes.mts";

const PAGES = [
  "apps/main/src/app/[lang]/(home)/page.tsx",
  "apps/main/src/app/[lang]/map/[slug]/page.tsx",
  "apps/main/src/app/[lang]/terms/page.tsx",
  "apps/main/src/app/[lang]/today/page.tsx",
  "apps/main/src/app/auth/apple/route.ts",
  "apps/api/src/app/auth/apple/android/route.ts",
  "apps/api/src/app/v1/mocks/route.ts",
];

const SOURCE = String.raw`
  URL(string: "https://www.zoonk.com/\(language(for: page))\(path)")
  mainPage("/terms#fair-use")
  URL(string: "https://www.zoonk.com/map/\(slug)")
  shareUrl("/map/$slug")
  resolve("/auth/apple/android")
  const val APPLE_RETURN_PATH = "/auth/apple"
  .get("/mocks")
  "/never-a-page"
`;

function routes(paths: string[], config = "") {
  const files: Files = {
    list: (folders) =>
      Promise.resolve(
        [...paths, "apps/main/next.config.ts"]
          .filter((path) => folders.some((folder) => path.startsWith(folder)))
          .map((path) => ({ id: path, path })),
      ),
    readAll: () => Promise.resolve(config),
  };

  return readWebRoutes(files);
}

async function lost(gone: string, config?: string) {
  const [current, released] = await Promise.all([
    routes(
      PAGES.filter((path) => !path.includes(gone)),
      config,
    ),
    routes(PAGES),
  ]);

  return losesRoutes({ current, released })
    ? lostAddresses({ current, platform: "android", released, source: SOURCE })
    : [];
}

describe("An app in a store opens a page that's gone", () => {
  it.each([
    ["map", ["www.zoonk.com/map/*"]],
    ["terms", ["www.zoonk.com/terms"]],
    ["app/auth/apple/route", ["www.zoonk.com/auth/apple"]],
    ["android", ["api.zoonk.com/auth/apple/android"]],
  ])("when %s is removed", async (gone, addresses) => {
    await expect(lost(gone)).resolves.toStrictEqual(addresses);
  });

  it("but not when it never opened the page, or the page redirects", async () => {
    const redirect = `{ destination: \`\${prefix}/legal\`, permanent: true, source: \`\${prefix}/terms\` }`;

    await expect(lost("today")).resolves.toStrictEqual([]);
    await expect(lost("terms", redirect)).resolves.toStrictEqual([]);
  });
});
