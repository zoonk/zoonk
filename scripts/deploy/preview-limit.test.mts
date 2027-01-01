import { describe, expect, it, test } from "vitest";
import { listChangedApps, parsePreviewApps } from "./preview-apps.mts";
import { readPreviews, refusePreview } from "./preview-limit.mts";

const NOW = "2026-12-31T12:00:00Z";

/** The runs GitHub lists, the newest first, from their titles in the order they were asked for. */
function previewsOf(titles: readonly string[], createdAt = NOW) {
  return readPreviews(
    titles
      .map((displayTitle, index) => ({ createdAt, displayTitle, number: index + 1 }))
      .toReversed(),
  );
}

/** What the last of these previews is told. */
function answerLast(titles: readonly string[]) {
  const [last, ...earlier] = previewsOf(titles);
  return last ? refusePreview(last, earlier) : "no preview";
}

test.each([
  [["apps/blog/src/app/posts.json", "apps/blog/public/a.webp"], ["blog"]],
  [["packages/ui/src/button.tsx"], ["api", "main"]],
  [
    ["apps/brands/src/app/page.tsx", "docs.md"],
    ["api", "main", "sites", "brands"],
  ],
  [
    ["apps/admin/src/a.ts", "apps/blog/src/b.ts"],
    ["api", "main", "admin", "blog"],
  ],
  [["apps/android/app/a.kt", ".github/workflows/ci.yml", "scripts/a.mts"], []],
])("previews of %j build %j", (files, apps) => {
  expect(listChangedApps(files).toSorted()).toStrictEqual(apps.toSorted());
});

test("a list by name brings the apps it needs, and a wrong name stops it", () => {
  expect(parsePreviewApps("people")).toStrictEqual(["api", "main", "people"]);
  expect(parsePreviewApps("blog")).toStrictEqual(["blog"]);
  expect(() => parsePreviewApps("main, web")).toThrow("No preview of web");
});

describe(refusePreview, () => {
  const PR = "Preview #42: api, main";

  it("stops a PR's third preview and everyone's eleventh, until 30 days pass", () => {
    const others = Array.from({ length: 10 }, (_, index) => `Preview #${index}: api, main`);

    expect(answerLast([PR, PR])).toBeNull();
    expect(answerLast([PR, PR, PR])).toContain("#42 already had 2 previews");
    expect(answerLast([...others, PR])).toContain("10 previews in the last 30 days");

    const [asked] = previewsOf([PR]);
    const old = previewsOf([...others, PR, PR], "2026-11-30T12:00:00Z");

    expect(asked && refusePreview({ ...asked, number: 99 }, old)).toBeNull();
  });

  it("counts only what was built for agents: none it refused, of the blog or the owner agreed to", () => {
    const blog = Array.from({ length: 12 }, () => "Preview #42: blog");
    const refused = Array.from({ length: 30 }, () => PR);

    expect(answerLast([...blog, "Preview #42: api, main (owner agreed)", PR, PR])).toBeNull();
    expect(answerLast([PR, PR, PR, PR, "Preview #42: blog"])).toBeNull();
    expect(answerLast([PR, PR, PR, "Preview #42: api, main (owner agreed)"])).toBeNull();
    expect(answerLast([...refused, "Preview #7: api, main"])).toBeNull();
  });
});
