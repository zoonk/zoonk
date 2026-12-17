import { describe, expect, it } from "vitest";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanGraphSkill, parsePlanSettings } from "../path/plan-state";
import { type BuildPathInput, type BuiltPath, buildPath } from "./build-path";

function skill(skillId: string, fields: Partial<PlanGraphSkill> = {}): PlanGraphSkill {
  return { area: null, lessons: 6, name: skillId, round: 0, skillId, weight: null, ...fields };
}

function pathInput(overrides: Partial<BuildPathInput> = {}): BuildPathInput {
  return {
    goal: { kind: "learn" },
    graph: { skills: [skill("a"), skill("b"), skill("c", { round: 1 })] },
    items: [],
    lessons: [],
    prerequisites: new Map([["b", ["a"]]]),
    readiness: new Map(),
    settings: parsePlanSettings({}),
    ...overrides,
  };
}

function savedLesson(id: string, position: number): ExistingPlanItem {
  return {
    chapterId: null,
    completedAt: null,
    facts: null,
    id,
    kind: "lesson",
    lessonId: id,
    position,
    skillId: id,
    stage: null,
    status: "todo",
    titleSnapshot: id,
  };
}

function plannerLessons(ids: readonly string[]): BuildPathInput["lessons"] {
  return ids.map((id) => ({
    chapterId: null,
    lessonId: id,
    minutes: 4,
    skillIds: [id],
    title: id,
  }));
}

function save({ items }: BuiltPath): ExistingPlanItem[] {
  return items.map(({ key, lessons, title, ...item }, position) => ({
    ...item,
    id: item.id ?? key,
    lessons,
    position,
    titleSnapshot: title,
  }));
}

function listKeys({ items }: BuiltPath) {
  return items.map(({ key }) => key);
}

function sumLessons({ items }: BuiltPath) {
  return items.reduce((sum, item) => sum + (item.kind === "lesson" ? (item.lessons ?? 1) : 0), 0);
}

function listStatuses(built: BuiltPath) {
  return built.items.flatMap(({ lessonId, status }) => (lessonId ? [[lessonId, status]] : []));
}

describe(buildPath, () => {
  it("cuts topics not outlined yet by their lessons, in stages of blocks with what closes each", () => {
    const input = pathInput();
    const built = buildPath(input);

    expect(built.items.map(({ key, lessons, stage }) => [key, lessons, stage])).toStrictEqual([
      ["skill:a#0", 3, 1],
      ["practice:skill:a#0", null, 1],
      ["skill:a#3", 3, 1],
      ["practice:skill:a#3", null, 1],
      ["skill:b#0", 3, 1],
      ["boss:1", null, 1],
      ["skill:b#3", 3, 2],
      ["practice:skill:b#3", null, 2],
      ["skill:c#0", 3, 2],
      ["practice:skill:c#0", null, 2],
      ["skill:c#3", 3, 2],
      ["boss:2", null, 2],
    ]);

    expect(sumLessons(built)).toBe(18);
    expect(buildPath(input)).toStrictEqual(built);
  });

  it("builds the same path again from what it saved", () => {
    const first = buildPath(pathInput());

    const again = buildPath(pathInput({ items: save(first), lastStage: first.lastStage }));

    expect(listKeys(again)).toStrictEqual(listKeys(first));
    expect(again.lastStage).toBe(first.lastStage);

    expect(again.items.map(({ facts, stage }) => [facts, stage])).toStrictEqual(
      first.items.map(({ facts, stage }) => [facts, stage]),
    );
  });

  it("knows the fight of a stage placement found known, and asks for it again once a lesson is to do", () => {
    const known = { ...savedLesson("a", 0), status: "testedOut" as const };

    const input = pathInput({
      graph: { skills: [skill("a", { lessons: 1 })] },
      items: [known],
      prerequisites: new Map(),
    });

    const built = buildPath(input);

    expect(built.items.map(({ key, status }) => [key, status])).toStrictEqual([
      ["lesson:a", "testedOut"],
      ["boss:1", "testedOut"],
    ]);

    const reopened = save(built).map((item) =>
      item.kind === "lesson" ? { ...item, status: "todo" as const } : item,
    );

    const again = buildPath({ ...input, items: reopened, lessons: plannerLessons(["a"]) });

    expect(again.items.at(-1)).toMatchObject({ key: "boss:1", status: "todo" });
  });

  it("orders undated exam work by weight and weakness within a round", () => {
    const input = pathInput({
      goal: { kind: "exam" },
      graph: {
        skills: [
          skill("known", { lessons: 3, weight: 5 }),
          skill("light", { lessons: 3, weight: 1 }),
          skill("heavy", { lessons: 3, weight: 4 }),
        ],
      },
      prerequisites: new Map(),
      readiness: new Map([
        ["known", { retrievabilityAtTarget: 1, stability: 10, state: "mastered" }],
      ]),
    });

    expect(
      buildPath(input).items.flatMap(({ kind, skillId }) => (kind === "lesson" ? [skillId] : [])),
    ).toStrictEqual(["heavy", "light", "known"]);
  });

  it.each([{}, { noticeDate: "2026-02-01" }])(
    "defaults to the first lessons of a base with either exam date setting %o",
    (settings) => {
      const input = pathInput({
        bases: [{ choices: ["deep", "essential", "quick", "skip"], known: false, skillId: "a" }],
        goal: { kind: "exam" },
        settings: parsePlanSettings(settings),
      });

      const base = buildPath(input).items.filter(({ skillId }) => skillId === "a");

      expect(base.reduce((sum, item) => sum + (item.lessons ?? 0), 0)).toBe(2);
    },
  );

  it("keeps a started stage whole when new evidence reorders the exam; held-back lessons stay out", () => {
    const ids = ["a", "b", "c", "d"];

    const weights = new Map([
      ["a", 1],
      ["b", 4],
      ["c", 3],
      ["d", 2],
    ]);

    const input = pathInput({
      goal: { kind: "exam" },
      graph: { skills: [...weights].map(([id, weight]) => skill(id, { outlined: true, weight })) },
      lessons: plannerLessons(ids),
      prerequisites: new Map(),
    });

    const before = buildPath(input);
    const saved = save(before);
    const [first] = saved;

    const after = buildPath({
      ...input,
      graph: {
        skills: ids.map((id, index) => skill(id, { outlined: true, weight: ids.length - index })),
      },
      heldLessonIds: new Set(["d"]),
      items: saved,
      startedItemIds: new Set([first?.id ?? ""]),
    });

    const kept = after.items.flatMap(({ id, lessonId }) =>
      lessonId ? [[id ?? "", lessonId]] : [],
    );

    expect(kept).toStrictEqual(
      saved.flatMap(({ id, lessonId }) => (lessonId && lessonId !== "d" ? [[id, lessonId]] : [])),
    );

    expect(after.items.at(-1)?.key).toBe(before.items.at(-1)?.key);
  });

  it("fills a started stage with a topic's own lessons once it's outlined", () => {
    const topic = { graph: { skills: [skill("a", { lessons: 9 })] }, prerequisites: new Map() };
    const before = buildPath(pathInput(topic));
    const ids = Array.from({ length: 9 }, (_, index) => `a${index}`);

    const after = buildPath(
      pathInput({
        ...topic,
        graph: { skills: [skill("a", { lessons: 9, outlined: true })] },
        items: save(before),
        lastStage: before.lastStage,
        lessons: plannerLessons(ids).map((lesson) => ({
          ...lesson,
          chapterId: "chapter",
          skillIds: ["a"],
        })),
      }),
    );

    expect(after.items.flatMap(({ lessonId }) => lessonId ?? [])).toStrictEqual(ids);

    expect(after.items.map(({ kind }) => kind)).toStrictEqual([
      "lesson",
      "lesson",
      "lesson",
      "practice",
      "lesson",
      "lesson",
      "lesson",
      "practice",
      "lesson",
      "lesson",
      "lesson",
      "boss",
    ]);
  });

  it("keeps a skipped lesson in its place while its topic is planned, and drops it with the topic", () => {
    const input = pathInput({
      graph: { skills: ["a", "b", "c"].map((id) => skill(id, { outlined: true })) },
      lessons: plannerLessons(["a", "b", "c"]),
      prerequisites: new Map(),
    });

    const skipped = save(buildPath(input)).map((item) =>
      item.lessonId === "b" ? { ...item, status: "skipped" as const } : item,
    );

    expect(listStatuses(buildPath({ ...input, items: skipped }))).toStrictEqual([
      ["a", "todo"],
      ["b", "skipped"],
      ["c", "todo"],
    ]);

    const without = { skills: input.graph.skills.filter(({ skillId }) => skillId !== "b") };

    expect(
      listStatuses(
        buildPath({
          ...input,
          graph: without,
          items: skipped,
          lessons: plannerLessons(["a", "c"]),
        }),
      ),
    ).toStrictEqual([
      ["a", "todo"],
      ["c", "todo"],
    ]);
  });
});
