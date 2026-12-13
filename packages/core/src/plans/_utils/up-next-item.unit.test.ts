import { describe, expect, it } from "vitest";
import { type UpNextCandidate, findUpNextItem } from "./up-next-item";

function lesson(id: string, status: "done" | "todo" = "todo"): UpNextCandidate {
  return { chapterId: `chapter-${id}`, id, kind: "lesson", lessonId: `lesson-${id}`, status };
}

describe(findUpNextItem, () => {
  it("is the plan item of the lesson the learner started, though the plan teaches another first", () => {
    const items = [lesson("first"), lesson("ahead")];

    const next = findUpNextItem({
      activeBlocks: [{ lessonId: "lesson-ahead", planItemId: "ahead" }],
      items,
    });

    expect(next?.id).toBe("ahead");
  });

  it("goes on to the next started lesson once the first one is done elsewhere", () => {
    const items = [lesson("first"), lesson("studied", "done"), lesson("later")];

    const next = findUpNextItem({
      activeBlocks: [
        { lessonId: "lesson-studied", planItemId: "studied" },
        { lessonId: "lesson-later", planItemId: "later" },
      ],
      items,
    });

    expect(next?.id).toBe("later");
  });

  it("finds a block's plan item by its lesson when the block has none", () => {
    const items = [lesson("first"), lesson("ahead")];

    const next = findUpNextItem({
      activeBlocks: [{ lessonId: "lesson-ahead", planItemId: null }],
      items,
    });

    expect(next?.id).toBe("ahead");
  });

  it("is the plan's next lesson before any lesson is started or once the started ones are done", () => {
    const items = [lesson("done", "done"), lesson("next"), lesson("after")];

    expect(findUpNextItem({ activeBlocks: [], items })?.id).toBe("next");
  });

  it("is a lesson, never the challenge that comes first", () => {
    const challenge: UpNextCandidate = { ...lesson("challenge"), kind: "boss", lessonId: null };

    expect(findUpNextItem({ activeBlocks: [], items: [challenge, lesson("next")] })?.id).toBe(
      "next",
    );
  });
});
