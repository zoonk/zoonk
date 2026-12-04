import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type CaptureItem, renderMedia } from "./media.mts";

const COMMIT = "c0ffee0";
const DIGEST = "d1ge57";

const FACTS = {
  build: { app: "main", commit: COMMIT, id: "build" },
  locale: "en",
  platform: "web",
  pointer: "coarse",
  scale: 3,
  scheme: "light",
  sha256: DIGEST,
  side: "after",
  steps: DIGEST,
} as const;

function shot(name: string, viewport: "laptop" | "phone" = "phone"): CaptureItem {
  return { ...FACTS, file: `${viewport}/light/${name}.png`, kind: "shot", name, viewport };
}

const VIDEO: CaptureItem = { ...FACTS, file: "phone/light.mp4", kind: "video", viewport: "phone" };

const SIDES = {
  after: [shot("today"), shot("plan"), shot("today", "laptop"), VIDEO],
  before: [shot("today"), shot("plan"), shot("today", "laptop"), VIDEO],
};

describe("the before-and-after section", () => {
  it("puts each screen and each video in its own panel, with only the first one open", () => {
    const { markdown } = renderMedia({ root: "tmp/pr-media", sides: SIDES });

    assert.deepEqual(
      markdown
        .split("\n")
        .filter((line) => line.startsWith("<details") || line.startsWith("<summary")),
      [
        "<details open>",
        "<summary>today</summary>",
        "<details>",
        "<summary>plan</summary>",
        "<details>",
        "<summary>Video · phone · light</summary>",
      ],
    );

    assert.match(
      markdown,
      /<summary>today<\/summary>\n\n\| \| Before \| After \|\n\| --- \| --- \| --- \|\n\| phone · light \| !\[Before: today · phone · light\]\(tmp\/pr-media\/before\/phone\/light\/today\.png\) \| !\[After: today · phone · light\]\(tmp\/pr-media\/after\/phone\/light\/today\.png\) \|\n\| laptop · light \| .+ \|\n\n<\/details>/u,
    );
  });

  it("keeps each video alone in its paragraph so GitHub plays it", () => {
    const { markdown } = renderMedia({ root: "tmp/pr-media", sides: SIDES });

    assert.match(
      markdown,
      /\*\*Before\*\*\n\n!\[\]\(tmp\/pr-media\/before\/phone\/light\.mp4\)\n\n\*\*After\*\*\n\n!\[\]\(tmp\/pr-media\/after\/phone\/light\.mp4\)\n\n<\/details>/u,
    );
  });

  it("leaves out pairs where nothing changed, along with their files", () => {
    const { attachments, markdown } = renderMedia({
      root: "tmp/pr-media",
      sides: SIDES,
      unchanged: new Set(["plan · phone · light"]),
    });

    assert.doesNotMatch(markdown, /plan/u);

    assert.deepEqual(attachments, [
      "tmp/pr-media/before/phone/light/today.png",
      "tmp/pr-media/after/phone/light/today.png",
      "tmp/pr-media/before/laptop/light/today.png",
      "tmp/pr-media/after/laptop/light/today.png",
      "tmp/pr-media/before/phone/light.mp4",
      "tmp/pr-media/after/phone/light.mp4",
    ]);
  });

  it("shows a screen's sketch under its pictures, and attaches it", () => {
    const { attachments, markdown } = renderMedia({
      root: "tmp/pr-media",
      sides: { after: [shot("goals"), shot("today")], before: [shot("today")] },
      sketches: new Map([["goals", "tmp/pr-media/sketch/goals.png"]]),
    });

    assert.match(
      markdown,
      /<summary>goals<\/summary>\n\n.+\n.+\n\| phone · light \| – \| .+ \|\n\nIts sketch, drawn before it was built: !\[Sketch: goals\]\(tmp\/pr-media\/sketch\/goals\.png\)\n\n<\/details>/u,
    );

    assert.equal(markdown.match(/Its sketch/gu)?.length, 1);
    assert.equal(attachments.at(-1), "tmp/pr-media/sketch/goals.png");
  });

  it("marks the missing side of a new screen", () => {
    const { markdown } = renderMedia({
      root: "tmp/pr-media",
      sides: { after: [shot("goals")], before: [] },
    });

    assert.match(markdown, /\| phone · light \| – \| !\[After: goals · phone · light\]/u);
  });
});
