import { mkdirSync, mkdtempSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { findOldEvidence } from "./review-evidence.mts";

function makeReviewFolder(paths: string[]): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-review-")));

  for (const path of paths) {
    const target = join(folder, path);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, "");
  }

  return folder;
}

const inAWeek = () => Date.now() + MS_PER_WEEK + 1000;

describe(findOldEvidence, () => {
  it("finds screenshots, recordings and test results and keeps notes, data and scripts", () => {
    const folder = makeReviewFolder([
      "REPORT.md",
      "report.html",
      "answers.json",
      "strings.xml",
      "walk.py",
      "movie.mp4/NOTES.md",
      "shots/Home.PNG",
      "walk.webm",
      "run.xcresult/Data/picture.png",
      "build/test-results/debug/run.xml",
      "build/test-results/debug/NOTES.md",
    ]);

    expect(findOldEvidence({ folder, now: inAWeek() }).toSorted()).toStrictEqual(
      ["build/test-results/debug/run.xml", "run.xcresult", "shots/Home.PNG", "walk.webm"].map(
        (path) => join(folder, path),
      ),
    );
  });

  it.each([
    { name: "a .keep file", protection: "takes/.keep" },
    { name: "a git checkout", protection: "repo/.git/HEAD" },
    { name: "a git worktree", protection: "repo/.git" },
  ])("keeps everything in a folder that holds $name", ({ protection }) => {
    const folder = makeReviewFolder([protection, "shots/home.png"]);

    expect(findOldEvidence({ folder, now: inAWeek() })).toStrictEqual([]);
  });

  it("keeps recent evidence, and old screenshots that were copied in recently", () => {
    const folder = makeReviewFolder(["before.png", "run.xcresult/Info.plist"]);
    const longAgo = new Date("2026-01-01T00:00:00Z");
    utimesSync(join(folder, "before.png"), longAgo, longAgo);

    expect(findOldEvidence({ folder, now: Date.now() })).toStrictEqual([]);
  });
});
