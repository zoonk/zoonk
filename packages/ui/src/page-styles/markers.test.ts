import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { findMarkers } from "./markers";

async function app(files: Record<string, string>) {
  const appDir = await mkdtemp(join(tmpdir(), "page-styles-"));

  await Promise.all(
    Object.entries(files).map(async ([file, text]) => {
      await mkdir(dirname(join(appDir, file)), { recursive: true });
      await writeFile(join(appDir, file), text);
    }),
  );

  return appDir;
}

const marker = (file: string) => `<PageStyles file="${file}" />`;

describe(findMarkers, () => {
  it("gives a page the route files around it, and the root layout every screen's sheet", async () => {
    const appDir = await app({
      "[lang]/(home)/page.tsx": marker("[lang]/(home)/page.tsx"),
      "[lang]/layout.tsx": `<PageStylesRoot>${marker("[lang]/layout.tsx")}</PageStylesRoot>`,
      "[lang]/loading.tsx": "",
      "[lang]/today/page.tsx": marker("[lang]/today/page.tsx"),
    });

    const markers = findMarkers(appDir)
      .map((found) => ({ ...found, routeFiles: found.routeFiles.toSorted() }))
      .toSorted((a, b) => a.file.localeCompare(b.file));

    expect(markers).toStrictEqual([
      {
        file: "[lang]/(home)/page.tsx",
        root: false,
        routeFiles: ["[lang]/(home)/page.tsx", "[lang]/layout.tsx", "[lang]/loading.tsx"],
      },
      { file: "[lang]/layout.tsx", root: true, routeFiles: [] },
      {
        file: "[lang]/today/page.tsx",
        root: false,
        routeFiles: ["[lang]/layout.tsx", "[lang]/loading.tsx", "[lang]/today/page.tsx"],
      },
    ]);
  });

  it("fails a page with no marker of its own or around it, which would block on every screen's styles", async () => {
    const appDir = await app({
      "[lang]/layout.tsx": marker("[lang]/layout.tsx"),
      "[lang]/today/page.tsx": "export default function Today() {}",
    });

    expect(() => findMarkers(appDir)).toThrow(
      '[lang]/today/page.tsx needs <PageStyles file="[lang]/today/page.tsx" />',
    );
  });

  it("fails a root layout with no marker, which leaves a resumed stream unable to tell it from the shell", async () => {
    const appDir = await app({
      "[lang]/layout.tsx": "<PageStylesRoot />",
      "[lang]/today/page.tsx": marker("[lang]/today/page.tsx"),
    });

    expect(() => findMarkers(appDir)).toThrow("[lang]/layout.tsx needs <PageStyles");
  });

  it("fails a marker that names another file, so a copied page can't take its source's sheet", async () => {
    const appDir = await app({
      "[lang]/layout.tsx": marker("[lang]/layout.tsx"),
      "[lang]/plan/page.tsx": marker("[lang]/today/page.tsx"),
    });

    expect(() => findMarkers(appDir)).toThrow('write file="[lang]/plan/page.tsx"');
  });

  it("fails an MDX page with no marker, since MDX pages render like any other", async () => {
    const appDir = await app({
      "[lang]/layout.tsx": marker("[lang]/layout.tsx"),
      "[lang]/notes/page.mdx": "# Notes",
    });

    expect(() => findMarkers(appDir)).toThrow(
      '[lang]/notes/page.mdx needs <PageStyles file="[lang]/notes/page.mdx" />',
    );
  });
});
