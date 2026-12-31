import { describe, expect, it, test } from "vitest";
import { type PreviewApp, listChangedApps, parsePreviewApps } from "./preview-apps.mts";
import { type PreviewRun, getPreviewTitle, refusePreview } from "./preview-limit.mts";

const LEARN: PreviewApp[] = ["api", "main"];

function runsOf(count: number, pr: (index: number) => number, apps = LEARN): PreviewRun[] {
  return Array.from({ length: count }, (_, index) => ({
    conclusion: "success",
    displayTitle: getPreviewTitle({ apps, pr: pr(index) }),
  }));
}

test.each([
  [["apps/blog/src/app/posts.json", "apps/blog/public/a.webp"], ["blog"]],
  [["packages/ui/src/button.tsx"], ["api", "main"]],
  [
    ["apps/sites/src/app/page.tsx", "docs.md"],
    ["api", "main", "sites"],
  ],
  [
    ["apps/admin/src/a.ts", "apps/blog/src/b.ts"],
    ["api", "main", "admin", "blog"],
  ],
  [["apps/android/app/a.kt", ".github/workflows/ci.yml", "scripts/a.mts"], []],
])("previews of %j build %j", (files, apps) => {
  expect(listChangedApps(files)).toStrictEqual(apps);
});

test("a list by name brings the apps it needs, and a wrong name stops it", () => {
  expect(parsePreviewApps("people")).toStrictEqual(["api", "main", "people"]);
  expect(parsePreviewApps("blog")).toStrictEqual(["blog"]);
  expect(parsePreviewApps("")).toStrictEqual(LEARN);
  expect(() => parsePreviewApps("main, web")).toThrow("No preview of web");
});

describe(refusePreview, () => {
  it("stops a PR's third preview, and leaves other PRs alone", () => {
    const runs = runsOf(2, () => 42);

    expect(refusePreview({ apps: LEARN, pr: 42, runs })).toContain("#42 already had 2 previews");
    expect(refusePreview({ apps: LEARN, pr: 4, runs })).toBeNull();
  });

  it("stops everyone's eleventh in 30 days", () => {
    expect(refusePreview({ apps: LEARN, pr: 42, runs: runsOf(9, (index) => index) })).toBeNull();

    expect(refusePreview({ apps: LEARN, pr: 42, runs: runsOf(10, (index) => index) })).toContain(
      "10 previews in the last 30 days",
    );
  });

  it("counts neither the blog's previews nor canceled ones", () => {
    const blog = runsOf(20, () => 42, ["blog"]);
    const canceled = runsOf(20, () => 42).map((run) => ({ ...run, conclusion: "cancelled" }));

    expect(refusePreview({ apps: LEARN, pr: 42, runs: [...blog, ...canceled] })).toBeNull();
    expect(refusePreview({ apps: ["blog"], pr: 42, runs: runsOf(20, () => 42) })).toBeNull();
  });
});
