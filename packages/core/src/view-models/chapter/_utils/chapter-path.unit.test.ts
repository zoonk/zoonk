import { describe, expect, it } from "vitest";
import { listChapterClosers, orderByPlan } from "./chapter-path";

function lesson(lessonId: string, chapterId = "ch") {
  return { chapterId, kind: "lesson" as const, lessonId, status: "todo" as const };
}

function closer(kind: "boss" | "practice", status: "done" | "testedOut" | "todo" = "todo") {
  return { chapterId: null, kind, lessonId: null, status };
}

describe(listChapterClosers, () => {
  it("puts each block's closer after its last lesson, and only the chapter's own", () => {
    const items = [
      lesson("a"),
      lesson("b"),
      closer("practice", "done"),
      lesson("x", "other"),
      closer("practice"),
      lesson("c"),
      closer("boss"),
    ];

    expect(listChapterClosers({ chapterId: "ch", items })).toStrictEqual([
      { afterLessonId: "b", kind: "practice", state: "done" },
      { afterLessonId: "c", kind: "trickster", state: "todo" },
    ]);
  });

  it("keeps a practice in sight once the lesson before it is skipped", () => {
    const items = [lesson("a"), { ...lesson("b"), status: "skipped" as const }, closer("practice")];

    expect(listChapterClosers({ chapterId: "ch", items })).toStrictEqual([
      { afterLessonId: "a", kind: "practice", state: "todo" },
    ]);
  });

  it("leaves out a closer a test made needless", () => {
    const items = [lesson("a"), closer("practice", "testedOut")];

    expect(listChapterClosers({ chapterId: "ch", items })).toStrictEqual([]);
  });
});

describe(orderByPlan, () => {
  it("lists the lessons in the plan's order, then the ones it leaves out", () => {
    const lessons = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const items = [lesson("c"), lesson("a"), lesson("b")];

    expect(orderByPlan({ chapterId: "ch", items, lessons }).map(({ id }) => id)).toStrictEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });
});
