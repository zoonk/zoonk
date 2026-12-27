import { describe, expect, it } from "vitest";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanGraphSkill, parsePlanSettings } from "../path/plan-state";
import { type BuildPathInput, type BuiltPath, buildPath } from "./build-path";

function skill(skillId: string, fields: Partial<PlanGraphSkill> = {}): PlanGraphSkill {
  return { area: null, lessons: 6, name: skillId, round: 0, skillId, weight: null, ...fields };
}

function subjectSkill(skillId: string, area: string, weight: number): PlanGraphSkill {
  return skill(skillId, { area, weight });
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

function listLessons({ items }: BuiltPath) {
  return items.flatMap(({ lessonId }) => lessonId ?? []);
}

function sumLessons({ items }: BuiltPath) {
  return items.reduce((sum, item) => sum + (item.kind === "lesson" ? (item.lessons ?? 1) : 0), 0);
}

function listStatuses(built: BuiltPath) {
  return built.items.flatMap(({ lessonId, status }) => (lessonId ? [[lessonId, status]] : []));
}

function listSkills({ items }: BuiltPath) {
  return [...new Set(items.flatMap(({ skillId }) => (skillId ? [skillId] : [])))];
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
      readiness: new Map([["known", { retrievability: 1, stability: 10, state: "mastered" }]]),
    });

    expect(
      buildPath(input).items.flatMap(({ kind, skillId }) => (kind === "lesson" ? [skillId] : [])),
    ).toStrictEqual(["heavy", "light", "known"]);
  });

  it("brings forward what a heavy subject waits for, so an essay starts before lighter subjects end", () => {
    const input = pathInput({
      goal: { kind: "exam" },
      graph: {
        skills: [
          subjectSkill("read", "Languages", 3),
          subjectSkill("grammar", "Languages", 3),
          subjectSkill("argue", "Languages", 3),
          subjectSkill("algebra", "Mathematics", 3),
          subjectSkill("geometry", "Mathematics", 3),
          subjectSkill("cells", "Science", 3),
          subjectSkill("ecology", "Science", 3),
          subjectSkill("essay", "Essay", 5),
        ],
      },
      prerequisites: new Map([
        ["grammar", ["read"]],
        ["argue", ["read"]],
        ["essay", ["read", "argue"]],
      ]),
    });

    expect(listSkills(buildPath(input))).toStrictEqual([
      "read",
      "algebra",
      "argue",
      "cells",
      "essay",
      "grammar",
      "geometry",
      "ecology",
    ]);
  });

  it("starts every subject the notice scores at once, one drawn late with no topics included", () => {
    const skills = [
      skill("constitution", { area: "Law", topics: ["Rights"], weight: 1 }),
      skill("statutes", { area: "Law", round: 1, topics: ["Statutes"], weight: 1 }),
      skill("english", { area: "English", round: 3, topics: [], weight: 5 }),
    ];

    const input = pathInput({
      goal: { kind: "exam" },
      graph: { skills },
      prerequisites: new Map(),
      scoredAreas: new Set(["Law", "English"]),
    });

    expect(listSkills(buildPath(input))).toStrictEqual(["english", "constitution", "statutes"]);

    expect(listSkills(buildPath({ ...input, scoredAreas: undefined }))).toStrictEqual([
      "constitution",
      "statutes",
      "english",
    ]);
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

  it("brings a topic missed in a mock ahead of others worth the same", () => {
    const skills = ["fractions", "ratios", "probability"].map((id) => skill(id, { weight: 1 }));

    const input = pathInput({
      goal: { kind: "exam" },
      graph: { skills },
      prerequisites: new Map(),
    });

    const missed = { ...input, mockMisses: new Map([["probability", "missed" as const]]) };

    expect(listSkills(buildPath(input))).toStrictEqual(["fractions", "ratios", "probability"]);
    expect(listSkills(buildPath(missed))).toStrictEqual(["probability", "fractions", "ratios"]);
  });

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

  describe("a goal of subjects that don't build on each other", () => {
    const skills = [
      skill("maps", { area: "Geography", lessons: 7 }),
      skill("climate", { area: "Geography", lessons: 4 }),
      skill("antiquity", { area: "History", lessons: 5 }),
      skill("planets", { area: "Science", lessons: 6, round: 1 }),
      skill("eclipses", { area: "Science", lessons: 4, round: 1 }),
      skill("energy", { area: "Science", lessons: 4, round: 1 }),
      skill("light", { area: "Science", lessons: 4, round: 1 }),
      skill("heat", { area: "Science", lessons: 4, round: 1 }),
      skill("forces", { area: "Science", lessons: 4, round: 1 }),
      skill("prices", { area: "Economics", lessons: 5, round: 2 }),
    ];

    const input = pathInput({
      graph: { skills: skills.map((item) => ({ ...item, outlined: true })) },
      lessons: skills.flatMap(({ lessons, skillId }) =>
        Array.from({ length: lessons }, (_, index) => ({
          chapterId: `${skillId}-chapter`,
          lessonId: `${skillId}-${index}`,
          minutes: 3,
          skillIds: [skillId],
          title: `${skillId} ${index}`,
        })),
      ),
      prerequisites: new Map([
        // One topic that borrows from another subject keeps neither subject waiting for the other.
        ["eclipses", ["planets", "maps"]],
      ]),
    });

    const areaOf = new Map(skills.map((item) => [item.skillId, item.area]));

    const listAreas = (items: BuiltPath["items"]) =>
      items.flatMap(({ skillId }) => (skillId ? [areaOf.get(skillId)] : []));

    it("teaches a block of each in turn from the first stage", () => {
      const { items } = buildPath(input);
      const areas = listAreas(items);
      const opening = new Set(listAreas(items.filter(({ stage }) => stage === 1)));

      expect(opening).toStrictEqual(new Set(["Geography", "History", "Science"]));
      expect(areas.indexOf("Economics")).toBeLessThan(15);
    });

    function endBlock(built: BuiltPath, status: "done" | "skipped") {
      const items = save(built);
      const next = items.findIndex((item) => item.status === "todo");
      const end = items.findIndex((item, index) => index > next && item.kind !== "lesson");

      return buildPath({
        ...input,
        items: items.map((item, index) =>
          index >= next && index <= end ? { ...item, status } : item,
        ),
        lastStage: built.lastStage,
      });
    }

    it("keeps what comes next while the learner studies and skips", () => {
      const first = buildPath(input);
      const statuses = ["done", "skipped", "done", "done", "skipped"] as const;
      const studied = statuses.reduce((built, status) => endBlock(built, status), first);

      expect(listLessons(studied)).toStrictEqual(listLessons(first));
    });

    it("keeps a started stage's subjects once a lesson is added to one of them", () => {
      const lessons = ["map-1", "map-2"].map((lessonId) => ({
        chapterId: null,
        lessonId,
        minutes: 3,
        skillIds: ["maps"],
        title: lessonId,
      }));

      const started = pathInput({
        graph: {
          skills: [
            skill("maps", { area: "Geography", lessons: 13 }),
            skill("prices", { area: "Economics", lessons: 10 }),
          ],
        },
        lessons: lessons.slice(0, 1),
        prerequisites: new Map(),
      });

      const first = buildPath(started);

      const rebuild = (built: BuiltPath) =>
        buildPath({
          ...started,
          items: save(built).map((item) =>
            item.lessonId === "map-1" ? { ...item, status: "done" } : item,
          ),
          lastStage: built.lastStage,
          lessons,
        });

      const settled = rebuild(rebuild(first));

      expect(
        listSkills({ ...settled, items: settled.items.filter(({ stage }) => stage === 1) }),
      ).toStrictEqual(["maps", "prices"]);

      expect(listKeys(rebuild(settled))).toStrictEqual(listKeys(settled));
    });

    it("keeps a subject's own order when most of it builds on what comes before", () => {
      const chained = pathInput({
        graph: { skills },
        prerequisites: new Map([
          ["antiquity", ["maps"]],
          ["planets", ["antiquity"]],
          ["eclipses", ["planets"]],
          ["prices", ["eclipses"]],
        ]),
      });

      expect(listSkills(buildPath(chained))).toStrictEqual(skills.map(({ skillId }) => skillId));
    });
  });

  describe("a career change", () => {
    const career = [
      skill("run", { area: "Python" }),
      skill("values", { area: "Python" }),
      skill("small-project", { area: "Portfolio", outcome: true }),
      skill("small-case-study", { area: "Portfolio", outcome: true }),
      skill("web", { area: "Web", round: 1 }),
      skill("web-project", { area: "Portfolio", outcome: true, round: 1 }),
      skill("resume", { area: "Job search", outcome: true, round: 2 }),
      skill("openings", { area: "Job search", outcome: true, round: 2 }),
    ];

    // A shared case study's listed prerequisites can sit later in this graph, so none is kept, and
    // the job search lists only that first case study.
    const prerequisites = new Map([
      ["values", ["run"]],
      ["small-project", ["values"]],
      ["web", ["values"]],
      ["web-project", ["web"]],
      ["resume", ["small-case-study"]],
      ["openings", ["resume"]],
    ]);

    it("builds each project after its phase's skills and ends with the job search", () => {
      const built = buildPath(pathInput({ graph: { skills: career }, prerequisites }));

      expect(listSkills(built)).toStrictEqual(career.map(({ skillId }) => skillId));
    });

    it("moves a job search an older path brought forward back to the end", () => {
      const early = career.map((item) =>
        item.area === "Job search" ? { ...item, round: 0 } : item,
      );

      const first = buildPath(pathInput({ graph: { skills: early }, prerequisites }));

      expect(listSkills(first).indexOf("resume")).toBeLessThan(listSkills(first).indexOf("web"));

      const again = buildPath(
        pathInput({
          graph: { skills: career },
          items: save(first),
          lastStage: first.lastStage,
          prerequisites,
        }),
      );

      expect(listSkills(again)).toStrictEqual(career.map(({ skillId }) => skillId));
    });
  });
});
