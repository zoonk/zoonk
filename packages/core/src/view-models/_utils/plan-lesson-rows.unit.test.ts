import { describe, expect, it } from "vitest";
import { buildPlanLessonRows } from "./plan-lesson-rows";

const CHAPTER = "sintomas";

const LESSONS = ["localizacao", "intensidade", "frequencia", "inicio", "mudancas", "febre"].map(
  (id) => ({ id, skillIds: [] }),
);

function lessonItem(lessonId: string, status: "done" | "skipped" | "testedOut" | "todo") {
  return { chapterId: CHAPTER, kind: "lesson" as const, lessonId, status };
}

const PLANNED = [
  lessonItem("localizacao", "done"),
  lessonItem("intensidade", "testedOut"),
  lessonItem("frequencia", "done"),
  lessonItem("inicio", "skipped"),
];

function rows({
  finished = [],
  items = PLANNED,
  session = [],
}: {
  finished?: string[];
  items?: Parameters<typeof buildPlanLessonRows>[0]["items"];
  session?: string[];
}) {
  return buildPlanLessonRows({
    chapterId: CHAPTER,
    finishedLessonIds: new Set(finished),
    items,
    lessons: LESSONS,
    sessionLessonIds: session,
  }).map((row) => [row.lessonId, row.plan, row.state]);
}

describe(buildPlanLessonRows, () => {
  it("offers a lesson the old plan had set aside as the next lesson", () => {
    expect(rows({})).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "done"],
      ["frequencia", "planned", "done"],
      ["inicio", "planned", "next"],
      ["mudancas", "notPlanned", "upcoming"],
      ["febre", "notPlanned", "upcoming"],
    ]);
  });

  it("marks a lesson the plan leaves out done once the learner finished it, and still never next", () => {
    expect(rows({ finished: ["mudancas"], session: ["febre"] })).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "done"],
      ["frequencia", "planned", "done"],
      ["inicio", "planned", "next"],
      ["mudancas", "notPlanned", "done"],
      ["febre", "notPlanned", "upcoming"],
    ]);
  });

  it("goes by the plan's item for a planned lesson, so its count matches the Plan's", () => {
    const items = [lessonItem("localizacao", "todo")];

    expect(rows({ finished: ["localizacao"], items })[0]).toStrictEqual([
      "localizacao",
      "planned",
      "next",
    ]);
  });

  it("plans every lesson of a whole-chapter item, next in page order", () => {
    const items = [
      { chapterId: CHAPTER, kind: "chapter" as const, lessonId: null, status: "todo" as const },
    ];

    expect(rows({ finished: ["localizacao"], items }).slice(0, 2)).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "next"],
    ]);
  });

  it("counts a lesson placed in two chapters only in the chapter its plan item names", () => {
    const items = [{ ...lessonItem("localizacao", "todo"), chapterId: "outra-unidade" }];

    expect(rows({ items })[0]).toStrictEqual(["localizacao", "notPlanned", "upcoming"]);
  });

  it("offers the first lesson of a whole chapter the old plan had set aside", () => {
    const chapter = { chapterId: CHAPTER, kind: "chapter" as const, lessonId: null };
    const items = [{ ...chapter, status: "skipped" as const }];

    expect(rows({ items })[0]).toStrictEqual(["localizacao", "planned", "next"]);
  });

  it("plans every lesson when the goal has no plan", () => {
    expect(rows({ items: [] }).map(([, plan]) => plan)).toStrictEqual(LESSONS.map(() => "planned"));
  });
});
