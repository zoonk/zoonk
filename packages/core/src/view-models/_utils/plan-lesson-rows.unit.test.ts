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
  deadline,
  finished = [],
  items = PLANNED,
  session = [],
}: {
  deadline: boolean;
  finished?: string[];
  items?: Parameters<typeof buildPlanLessonRows>[0]["items"];
  session?: string[];
}) {
  return buildPlanLessonRows({
    chapterId: CHAPTER,
    deadline,
    finishedLessonIds: new Set(finished),
    items,
    lessons: LESSONS,
    sessionLessonIds: session,
  }).map((row) => [row.lessonId, row.plan, row.state]);
}

describe(buildPlanLessonRows, () => {
  it("keeps a lesson a dated plan set aside in the plan, like the Plan's count, and never offers it next", () => {
    expect(rows({ deadline: true })).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "done"],
      ["frequencia", "planned", "done"],
      ["inicio", "setAside", "upcoming"],
      ["mudancas", "notPlanned", "upcoming"],
      ["febre", "notPlanned", "upcoming"],
    ]);
  });

  it("leaves a lesson an undated plan set aside out of the plan", () => {
    expect(rows({ deadline: false })[3]).toStrictEqual(["inicio", "notPlanned", "upcoming"]);
  });

  it("marks a lesson the plan leaves out done once the learner finished it, and still never next", () => {
    expect(rows({ deadline: true, finished: ["mudancas"], session: ["febre"] })).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "done"],
      ["frequencia", "planned", "done"],
      ["inicio", "setAside", "upcoming"],
      ["mudancas", "notPlanned", "done"],
      ["febre", "notPlanned", "upcoming"],
    ]);
  });

  it("goes by the plan's item for a planned lesson, so its count matches the Plan's", () => {
    const items = [lessonItem("localizacao", "todo")];

    expect(rows({ deadline: false, finished: ["localizacao"], items })[0]).toStrictEqual([
      "localizacao",
      "planned",
      "next",
    ]);
  });

  it("plans every lesson of a whole-chapter item, next in page order", () => {
    const items = [
      { chapterId: CHAPTER, kind: "chapter" as const, lessonId: null, status: "todo" as const },
    ];

    expect(rows({ deadline: false, finished: ["localizacao"], items }).slice(0, 2)).toStrictEqual([
      ["localizacao", "planned", "done"],
      ["intensidade", "planned", "next"],
    ]);
  });

  it("counts a lesson placed in two chapters only in the chapter its plan item names", () => {
    const items = [{ ...lessonItem("localizacao", "todo"), chapterId: "outra-unidade" }];

    expect(rows({ deadline: false, items })[0]).toStrictEqual([
      "localizacao",
      "notPlanned",
      "upcoming",
    ]);
  });

  it("gives a whole-chapter item's lessons its place, so one it set aside offers no Continue", () => {
    const chapter = { chapterId: CHAPTER, kind: "chapter" as const, lessonId: null };
    const items = [{ ...chapter, status: "skipped" as const }];

    expect(rows({ deadline: true, items }).map(([, plan, state]) => [plan, state])).toStrictEqual(
      LESSONS.map(() => ["setAside", "upcoming"]),
    );

    expect(rows({ deadline: false, items })[0]).toStrictEqual([
      "localizacao",
      "notPlanned",
      "upcoming",
    ]);
  });

  it("plans every lesson when the goal has no plan", () => {
    expect(rows({ deadline: false, items: [] }).map(([, plan]) => plan)).toStrictEqual(
      LESSONS.map(() => "planned"),
    );
  });
});
