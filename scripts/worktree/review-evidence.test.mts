import { mkdirSync, mkdtempSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { findOldEvidence } from "./review-evidence.mts";

function makeReviewFolder(paths: string[]): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-review-")));

  for (const path of paths) {
    const target = join(root, path);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, "");
  }

  return root;
}

const inAWeek = () => Date.now() + MS_PER_WEEK + 1000;

describe(findOldEvidence, () => {
  it("finds screenshots, recordings and test results and keeps notes, data and scripts", () => {
    const root = makeReviewFolder([
      "task/REPORT.md",
      "task/report.html",
      "task/answers.json",
      "task/walk.py",
      "task/shots/Home.PNG",
      "task/walk.mp4",
      "task/run.xcresult/Data/picture.png",
      "notes/REPORT.md",
      "loose.png",
    ]);

    const found = findOldEvidence({ now: inAWeek(), root });

    expect(found.map(({ folder }) => folder)).toStrictEqual([join(root, "task")]);

    expect(found.flatMap(({ evidence }) => evidence).toSorted()).toStrictEqual(
      ["task/run.xcresult", "task/shots/Home.PNG", "task/walk.mp4"].map((path) => join(root, path)),
    );
  });

  it("keeps everything in a folder marked .keep or holding a git checkout", () => {
    const root = makeReviewFolder([
      "marked/.keep",
      "marked/takes/guitar.wav",
      "checkout/repo/.git/HEAD",
      "checkout/repo/public/logo.png",
      "worktree/repo/.git",
      "worktree/repo/public/logo.png",
    ]);

    expect(findOldEvidence({ now: inAWeek(), root })).toStrictEqual([]);
  });

  it("keeps old screenshots that were copied in recently", () => {
    const root = makeReviewFolder(["task/before.png"]);
    const longAgo = new Date("2026-01-01T00:00:00Z");
    utimesSync(join(root, "task/before.png"), longAgo, longAgo);

    expect(findOldEvidence({ now: Date.now(), root })).toStrictEqual([]);
  });
});
