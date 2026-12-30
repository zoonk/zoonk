import { randomUUID } from "node:crypto";
import { type CourseLevel, type PlanItem } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { type CountedLesson, type UnwrittenLessons } from "../../plans/_utils/half-studied";
import { type CertifiableItem, type LevelChapter, listCertificateUnits } from "./certificate-units";

const COURSE = "course";
const GOAL = { id: "goal", kind: "learn" } as const;
const PLAN_CREATED_AT = new Date("2026-10-01T12:00:00Z");
const BEFORE = new Date("2026-09-01T12:00:00Z");
const AFTER = new Date("2026-10-15T12:00:00Z");

function lesson({
  chapterId,
  level = "beginner",
  stage = 1,
  status = "done",
}: {
  chapterId: string | null;
  level?: CourseLevel | null;
  stage?: number;
  status?: PlanItem["status"];
}): CertifiableItem {
  return {
    chapterId,
    completedAt: status === "todo" ? null : AFTER,
    kind: "lesson",
    lessonId: chapterId ? randomUUID() : null,
    lessons: null,
    level,
    minutes: 5,
    skillId: chapterId ? `${chapterId}-skill` : null,
    stageId: stage,
    status,
  };
}

function item(
  kind: PlanItem["kind"],
  { stage = 1, status = "done" }: { stage?: number; status?: PlanItem["status"] } = {},
): CertifiableItem {
  return { ...lesson({ chapterId: null, level: null, stage, status }), kind };
}

function chapter(chapterId: string, level: CourseLevel = "beginner", createdAt = BEFORE) {
  return { chapterId, createdAt, level, taughtInPlan: false } satisfies LevelChapter;
}

const TWO_LEVELS = {
  chapters: [chapter("o1", "overview"), chapter("o2", "overview"), chapter("b1"), chapter("b2")],
  items: [
    lesson({ chapterId: "o1", level: "overview" }),
    lesson({ chapterId: "o2", level: "overview" }),
    item("boss"),
    lesson({ chapterId: "b1", stage: 2 }),
    lesson({ chapterId: "b2", stage: 2 }),
    item("boss", { stage: 2 }),
  ],
};

function units({
  chapters = TWO_LEVELS.chapters,
  extraSkills = [],
  goal = GOAL,
  heldKeys = [],
  items = TWO_LEVELS.items,
  taught = [],
  levelCourseId = COURSE,
  missing = [],
  pastSize = [],
}: {
  chapters?: LevelChapter[];
  /** Graph skills the plan holds no item of. */
  extraSkills?: Pick<CertifiableItem, "level" | "skillId">[];
  goal?: Parameters<typeof listCertificateUnits>[0]["goal"];
  heldKeys?: string[];
  items?: CertifiableItem[];
  /** Lessons and what they teach, over each item's own skill. */
  taught?: CountedLesson[];
  levelCourseId?: string | null;
  missing?: UnwrittenLessons[];
  /** Lessons the course teaches past what the plan asks of each topic. */
  pastSize?: CountedLesson[];
} = {}) {
  const taughtIds = new Set(taught.map((entry) => entry.lessonId));

  const held = items.flatMap((entry) =>
    entry.lessonId && !taughtIds.has(entry.lessonId)
      ? [
          {
            chapterId: entry.chapterId,
            lessonId: entry.lessonId,
            skillIds: entry.skillId ? [entry.skillId] : [],
          },
        ]
      : [],
  );

  const graphSkills = [...items, ...extraSkills].filter((entry) => entry.skillId);
  const skillIds = [...new Set(graphSkills.flatMap((entry) => entry.skillId ?? []))];

  const skillLevels = new Map(
    graphSkills.flatMap((entry) =>
      entry.skillId && entry.level ? [[entry.skillId, [entry.level]] as const] : [],
    ),
  );

  return listCertificateUnits({
    goal,
    heldKeys: new Set(heldKeys),
    items,
    levelChapters: chapters,
    levelCourseId,
    planCreatedAt: PLAN_CREATED_AT,
    scope: {
      courseLessons: [...held, ...taught, ...pastSize],
      graphSkillIds: skillIds,
      keptSkills: skillIds.map((skillId) => ({ skillId })),
      lessons: [...held, ...taught],
      unwritten: missing,
    },
    skillLevels,
  });
}

function finished(list: ReturnType<typeof units>) {
  return list.filter((unit) => unit.finished).map((unit) => unit.key);
}

function fourStages(last: PlanItem["status"]): CertifiableItem[] {
  return [
    lesson({ chapterId: "a", stage: 1 }),
    lesson({ chapterId: "b", stage: 2 }),
    lesson({ chapterId: "c", stage: 3 }),
    item("boss", { stage: 3 }),
    lesson({ chapterId: "d", stage: 4 }),
    item("boss", { stage: 4, status: last }),
  ];
}

describe(listCertificateUnits, () => {
  it("certifies each whole level its plan finishes, and no plan certificate when they cover it", () => {
    const list = units();

    expect(list.map((unit) => [unit.key, unit.courseLevel, unit.chapterIds])).toStrictEqual([
      ["course:overview", "overview", ["o1", "o2"]],
      ["course:beginner", "beginner", ["b1", "b2"]],
      ["goal", null, ["o1", "o2", "b1", "b2"]],
    ]);

    expect(finished(list)).toStrictEqual(["course:overview", "course:beginner"]);
  });

  it("finishes a level mid-plan once its fight is won", () => {
    const items = TWO_LEVELS.items.map((entry) =>
      entry.stageId === 2 ? { ...entry, completedAt: null, status: "todo" as const } : entry,
    );

    expect(finished(units({ items }))).toStrictEqual(["course:overview"]);

    const challengeLeft = items.map((entry) =>
      entry.kind === "boss" ? { ...entry, completedAt: null, status: "todo" as const } : entry,
    );

    expect(finished(units({ items: challengeLeft }))).toStrictEqual([]);
  });

  it("certifies a level of several stages by the one fight after them, and by every fight it has", () => {
    const chapters = ["a", "b", "c", "d"].map((id) => chapter(id));

    expect(finished(units({ chapters, items: fourStages("done") }))).toStrictEqual([
      "course:beginner",
    ]);

    expect(finished(units({ chapters, items: fourStages("skipped") }))).toStrictEqual([]);
    expect(finished(units({ chapters, items: fourStages("done").slice(0, -1) }))).toStrictEqual([]);
  });

  it("requires half the lessons studied and a won challenge even at ten of ten done", () => {
    const chapters = [chapter("physics")];

    const earned = (studied: number, challenge: "done" | "todo") => {
      const lessons = Array.from({ length: 10 }, (_, index) =>
        lesson({ chapterId: "physics", status: index < studied ? "done" : "testedOut" }),
      );

      return finished(
        units({ chapters, items: [...lessons, item("boss", { status: challenge })] }),
      );
    };

    expect(earned(4, "done")).toStrictEqual([]);
    expect(earned(5, "todo")).toStrictEqual([]);
    expect(earned(5, "done")).toStrictEqual(["course:beginner"]);
  });

  it("certifies nothing tested out without one lesson studied", () => {
    const items = TWO_LEVELS.items.map((entry) =>
      entry.kind === "lesson" && entry.stageId === 1
        ? { ...entry, status: "testedOut" as const }
        : entry,
    );

    expect(finished(units({ items }))).toStrictEqual(["course:beginner"]);

    const allTestedOut = TWO_LEVELS.items.map((entry) =>
      entry.kind === "lesson" ? { ...entry, status: "testedOut" as const } : entry,
    );

    expect(finished(units({ items: allTestedOut }))).toStrictEqual([]);
  });

  it("needs half of its skills' lessons studied, written or not, not half of what the plan kept", () => {
    const items = TWO_LEVELS.items.map((entry) =>
      entry.stageId === 2 && entry.kind === "lesson" ? { ...entry, skillId: "waves" } : entry,
    );

    const taught = Array.from({ length: 3 }, () => ({
      chapterId: null,
      lessonId: randomUUID(),
      skillIds: ["waves"],
    }));

    expect(finished(units({ items, taught }))).toStrictEqual(["course:overview", "goal"]);

    expect(finished(units({ items, missing: [{ lessons: 3, skillId: "waves" }] }))).toStrictEqual([
      "course:overview",
      "goal",
    ]);

    expect(finished(units({ items, missing: [{ lessons: 2, skillId: "waves" }] }))).toStrictEqual([
      "course:overview",
      "course:beginner",
    ]);
  });

  it("certifies a small plan, but not a level whose course teaches far more than it asked for", () => {
    const items = [
      ...Array.from({ length: 3 }, () => lesson({ chapterId: "physics" })),
      item("boss"),
    ];

    const pastSize = Array.from({ length: 6 }, () => ({
      chapterId: "physics",
      lessonId: randomUUID(),
      skillIds: ["physics-skill"],
    }));

    expect(finished(units({ chapters: [chapter("physics")], items, pastSize }))).toStrictEqual([
      "goal",
    ]);
  });

  it("sizes a level by its graph skills, so one a dated plan left wholly out still counts", () => {
    const leftOut = { level: "beginner", skillId: "interference" } as const;

    expect(
      finished(
        units({ extraSkills: [leftOut], missing: [{ lessons: 10, skillId: "interference" }] }),
      ),
    ).toStrictEqual(["course:overview"]);
  });

  it("credits a level's lessons that another level holds, as they size it", () => {
    const items = TWO_LEVELS.items.map((entry) =>
      entry.chapterId === "o2" ? { ...entry, status: "testedOut" as const } : entry,
    );

    const taught = items.flatMap((entry) =>
      entry.level === "beginner" && entry.lessonId && entry.skillId
        ? [
            {
              chapterId: entry.chapterId,
              lessonId: entry.lessonId,
              skillIds: [entry.skillId, "o1-skill"],
            },
          ]
        : [],
    );

    expect(finished(units({ items, taught }))).toStrictEqual([
      "course:overview",
      "course:beginner",
    ]);
  });

  it("certifies a level started past its first chapter with the plan, and the next level whole", () => {
    const items = TWO_LEVELS.items.filter((entry) => entry.chapterId !== "o1");

    expect(finished(units({ items }))).toStrictEqual(["course:beginner", "goal"]);
  });

  it("certifies only the plan for a plan holding part of a level that predates it", () => {
    const items = [lesson({ chapterId: "b1" }), lesson({ chapterId: "b2" }), item("boss")];
    const chapters = ["b1", "b2", "b3", "b4"].map((id) => chapter(id));

    expect(finished(units({ chapters, items }))).toStrictEqual(["goal"]);
  });

  it("leaves out chapters attached after the plan began, and counts a level written for it", () => {
    const later = [...TWO_LEVELS.chapters, chapter("b3", "beginner", AFTER)];

    expect(finished(units({ chapters: later }))).toStrictEqual([
      "course:overview",
      "course:beginner",
    ]);

    const writtenForPlan = TWO_LEVELS.chapters.map((entry) => ({ ...entry, createdAt: AFTER }));
    const items = TWO_LEVELS.items.filter((entry) => entry.chapterId !== "o1");

    expect(finished(units({ chapters: writtenForPlan, items }))).toStrictEqual([
      "course:overview",
      "course:beginner",
    ]);
  });

  it("counts a chapter the plan left out as held when the plan teaches its skills elsewhere", () => {
    const items = TWO_LEVELS.items.filter((entry) => entry.chapterId !== "b2");

    const chapters = TWO_LEVELS.chapters.map((entry) =>
      entry.chapterId === "b2" ? { ...entry, taughtInPlan: true } : entry,
    );

    expect(finished(units({ chapters, items }))).toStrictEqual([
      "course:overview",
      "course:beginner",
    ]);
  });

  it("makes a level of a stage that mixes levels wait for that stage's fight", () => {
    const items = [
      lesson({ chapterId: "o1", level: "overview" }),
      lesson({ chapterId: "o2", level: "overview" }),
      lesson({ chapterId: "b1" }),
      lesson({ chapterId: "b2", status: "todo" }),
      item("boss", { status: "todo" }),
    ];

    expect(finished(units({ items }))).toStrictEqual([]);
  });

  it("counts other courses' lessons toward the plan certificate only", () => {
    const items = [...TWO_LEVELS.items, lesson({ chapterId: "elsewhere", level: null, stage: 2 })];

    expect(finished(units({ items }))).toStrictEqual([
      "course:overview",
      "course:beginner",
      "goal",
    ]);

    const todo = [
      ...TWO_LEVELS.items,
      lesson({ chapterId: "elsewhere", level: null, status: "todo" }),
    ];

    expect(finished(units({ items: todo }))).toStrictEqual(["course:overview", "course:beginner"]);
  });

  it("certifies only the plan without a Library course's levels, or without lessons in them", () => {
    expect(finished(units({ levelCourseId: null }))).toStrictEqual(["goal"]);

    const elsewhere = TWO_LEVELS.items.map((entry) => ({ ...entry, level: null }));

    expect(finished(units({ items: elsewhere }))).toStrictEqual(["goal"]);
  });

  it("covers a partial level with the learner's certificate of it from another goal", () => {
    const items = TWO_LEVELS.items.filter((entry) => entry.chapterId !== "b1");

    expect(finished(units({ items }))).toStrictEqual(["course:overview", "goal"]);

    expect(finished(units({ heldKeys: ["course:beginner"], items }))).toStrictEqual([
      "course:overview",
    ]);
  });

  it("has no units for language and explain goals", () => {
    expect(units({ goal: { ...GOAL, kind: "language" } })).toStrictEqual([]);
    expect(units({ goal: { ...GOAL, kind: "explain" } })).toStrictEqual([]);
  });
});
