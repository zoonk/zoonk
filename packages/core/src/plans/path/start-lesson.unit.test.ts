import { describe, expect, it } from "vitest";
import { type BuildPathInput, buildPath } from "./build-path";
import { type ExistingPlanItem } from "./plan-items";
import { parsePlanSettings } from "./plan-state";

const SKILL_LESSONS = [25, 15, 25, 15];

/** Before the graph gains S0 this plan opens with S1; after, with S0. */
const WRITTEN = "S1-0";

function shortExam({
  focusAreas = [],
  kind = "learn",
  rounds = [0, 0, 0, 0],
  prerequisites = new Map(),
  startLessonId = null,
  withoutFirst = false,
}: {
  focusAreas?: string[];
  kind?: "exam" | "learn";
  /** Each skill's round, in `SKILL_LESSONS` order. */
  rounds?: number[];
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  startLessonId?: string | null;
  /** The graph as it was before S0 joined it. */
  withoutFirst?: boolean;
}): BuildPathInput {
  const skills = [
    ...SKILL_LESSONS.map((lessons, index) => ({
      area: "Life",
      lessons,
      round: rounds[index] ?? 0,
      skillId: `S${index}`,
    })).filter((skill) => !withoutFirst || skill.skillId !== "S0"),
    ...focusAreas.map((area) => ({ area, lessons: 15, round: 0, skillId: `${area}-skill` })),
  ].map((skill) => ({ ...skill, name: skill.skillId, weight: 5 }));

  return {
    goal: { kind },
    graph: { skills },
    items: [],
    lessons: skills.flatMap((skill) =>
      Array.from({ length: skill.lessons }, (_, index) => ({
        chapterId: skill.skillId,
        lessonId: `${skill.skillId}-${index}`,
        minutes: 5,
        skillIds: [skill.skillId],
        title: `${skill.name} ${index}`,
      })),
    ),
    prerequisites,
    readiness: new Map(),
    settings: parsePlanSettings({ focusAreas }),
    startLessonId,
  };
}

function listLessons(input: BuildPathInput): string[] {
  return buildPath(input).items.flatMap((item) =>
    item.kind === "lesson" && item.lessonId ? [item.lessonId] : [],
  );
}

function saveItems(input: BuildPathInput): ExistingPlanItem[] {
  return buildPath(input).items.map((item, position) => ({
    ...item,
    id: `item-${position}`,
    position,
    titleSnapshot: item.title,
  }));
}

function findNextLesson(input: BuildPathInput): string | null | undefined {
  return buildPath(input).items.find((item) => item.kind === "lesson" && item.status === "todo")
    ?.lessonId;
}

function listToDo(input: BuildPathInput): string[] {
  return buildPath(input).items.flatMap((item) =>
    item.kind === "lesson" && item.status === "todo" && item.lessonId ? [item.lessonId] : [],
  );
}

/** Keeps only the first lessons of S0, so its stages end before S1's. */
function isShortS0(lessonId: string): boolean {
  return !lessonId.startsWith("S0") || Number(lessonId.slice(3)) < 12;
}

/** One lesson per chapter letter, each teaching the skill it names. */
function plan(
  chapters: Record<string, string>,
  extra: Partial<BuildPathInput> = {},
): BuildPathInput {
  const skills = [...new Set(Object.values(chapters))].map((skillId) => ({
    area: "Life",
    lessons: 0,
    name: skillId,
    round: 0,
    skillId,
    weight: 1,
  }));

  const lessons = Object.entries(chapters).map(([lessonId, skillId], index) => ({
    chapterId: lessonId.slice(0, 1),
    lessonId,
    minutes: 5,
    skillIds: [skillId],
    title: `${skillId} ${index}`,
  }));

  return {
    ...shortExam({}),
    graph: {
      skills: skills.map((skill) => ({
        ...skill,
        lessons: lessons.filter((lesson) => lesson.skillIds[0] === skill.skillId).length,
      })),
    },
    lessons,
    ...extra,
  };
}

/** Saves each build and builds again from it, the way the daily refresh does. */
function refreshes(input: BuildPathInput, times = 2): string[][] {
  const saved = { items: input.items };

  return Array.from({ length: times }, () => {
    const { items } = buildPath({ ...input, items: saved.items });

    saved.items = items.map((item, position) => ({
      ...item,
      id: item.id ?? item.key,
      position,
      titleSnapshot: item.title,
    }));

    return items.flatMap((item) =>
      item.kind === "lesson" && item.lessonId ? [item.lessonId] : [],
    );
  });
}

/** Saves a build with each row's key as its id, so a test can name a row it starts. */
function key(input: BuildPathInput): ExistingPlanItem[] {
  return buildPath(input).items.map((item, position) => ({
    ...item,
    id: item.key,
    position,
    titleSnapshot: item.title,
  }));
}

/** The plan's graph in the order given, one lesson per skill. */
function inOrder(input: BuildPathInput, skillIds: string[]): BuildPathInput["graph"] {
  const [skill] = input.graph.skills;

  return {
    skills: skillIds.flatMap((id) =>
      skill ? [{ ...skill, lessons: 1, name: id, skillId: id }] : [],
    ),
  };
}

describe("the first lesson a goal opens on", () => {
  it("stays first once the graph gains a skill ahead of it, and the plan covers the same lessons", () => {
    expect(listLessons(shortExam({ withoutFirst: true }))[0]).toBe(WRITTEN);

    const reordered = listLessons(shortExam({}));
    const kept = listLessons(shortExam({ startLessonId: WRITTEN }));

    expect(reordered[0]).not.toBe(WRITTEN);
    expect(kept[0]).toBe(WRITTEN);
    expect(kept.toSorted()).toStrictEqual(reordered.toSorted());
  });

  it.each([
    ["an earlier round", { rounds: [0, 0, 1, 1], startLessonId: "S2-0" }],
    [
      "the skills its skill builds on",
      { prerequisites: new Map([["S2", ["S0", "S1"]]]), startLessonId: "S2-0" },
    ],
    [
      "an exam's focus area",
      { focusAreas: ["Earth"], kind: "exam" as const, startLessonId: "S1-0" },
    ],
  ])("comes before %s, since the learner may already be playing it", (_, input) => {
    const { items } = buildPath(shortExam(input));

    expect(items[0]).toMatchObject({ lessonId: input.startLessonId });
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
  });

  it("leads through refreshes until the learner finishes it, and then the plan stays put", () => {
    const first = shortExam({
      prerequisites: new Map([["S2", ["S0", "S1"]]]),
      startLessonId: "S2-0",
    });

    const items = saveItems(first);

    const mark = (lessonId: string) =>
      items.map((item) =>
        item.lessonId === lessonId ? { ...item, status: "done" as const } : item,
      );

    expect(findNextLesson({ ...first, items })).toBe("S2-0");
    expect(findNextLesson({ ...first, items: mark("S0-3") })).toBe("S2-0");
    expect(findNextLesson({ ...first, items: mark("S2-0") })).toBe("S0-0");

    const other = items.find((item) => item.lessonId === "S0-2")?.id ?? "";

    expect(listLessons({ ...first, items, startedItemIds: new Set([other]) })).toStrictEqual(
      listLessons({ ...first, items }),
    );
  });

  it("moves to the front where an earlier plan put it, with the learner's next lesson after it", () => {
    const input = shortExam({
      prerequisites: new Map([["S2", ["S0", "S1"]]]),
      startLessonId: "S2-0",
    });

    const items = saveItems({ ...input, startLessonId: null });
    const started = items.find((item) => item.lessonId === "S2-0")?.id ?? "";

    expect(items.findIndex((item) => item.lessonId === "S2-0")).toBeGreaterThan(40);
    expect(listLessons({ ...input, items, startedItemIds: new Set([started]) })[0]).toBe("S2-0");

    const finished = items.map((item) =>
      item.lessonId === "S2-0" ? { ...item, status: "done" as const } : item,
    );

    const next = items.find((item) => item.lessonId === "S2-1")?.id ?? "";

    expect(findNextLesson({ ...input, items: finished, startedItemIds: new Set([next]) })).toBe(
      "S2-1",
    );
  });

  it("opens its stage once named, after the learner took lessons from the front of the plan that buried it", () => {
    const input = shortExam({});
    const saved = saveItems(input);
    const front = new Set(saved.filter((item) => item.kind === "lesson").slice(0, 11));

    const items = saved.map((item) =>
      front.has(item) ? { ...item, status: "done" as const } : item,
    );

    const started = items.find((item) => item.lessonId === "S0-19")?.id ?? "";
    const taking = { ...input, items, startedItemIds: new Set([started]) };

    expect(listToDo(taking).slice(0, 3)).toStrictEqual(["S0-11", "S0-12", "S0-13"]);

    expect(listToDo({ ...taking, startLessonId: "S0-19" }).slice(0, 3)).toStrictEqual([
      "S0-11",
      "S0-19",
      "S0-20",
    ]);
  });

  describe("against the rest of the plan", () => {
    it("leads its own chapter, and its chapter-mates keep what they build on", () => {
      const input = plan(
        { A0: "A", B0: "B", B1: "C" },
        { prerequisites: new Map([["C", ["A"]]]), startLessonId: "B0" },
      );

      expect(listLessons(input)).toStrictEqual(["B0", "A0", "B1"]);
    });

    it("leads when an earlier lesson shares its title", () => {
      const input = plan({ A0: "A", B0: "B" }, { startLessonId: "B0" });
      const lessons = input.lessons.map((lesson) => ({ ...lesson, title: "Same" }));

      expect(listLessons({ ...input, lessons })[0]).toBe("B0");
    });

    it("comes back to the front once started behind its own chapter's lessons", () => {
      const input = plan(
        { B0: "A", B1: "A", B2: "A", B3: "A", B4: "B" },
        { prerequisites: new Map([["B", ["A"]]]) },
      );

      const items = saveItems(input);
      const started = items.find((item) => item.lessonId === "B4")?.id ?? "";

      expect(
        listLessons({
          ...input,
          items,
          startLessonId: "B4",
          startedItemIds: new Set([started]),
        })[0],
      ).toBe("B4");
    });

    it("keeps a started lesson ahead of a topic the graph gains in an earlier round", () => {
      const full = shortExam({ rounds: [0, 1, 1, 1] });

      const first = {
        ...full,
        graph: {
          skills: full.graph.skills.map((skill) =>
            skill.skillId === "S0" ? { ...skill, lessons: 12 } : skill,
          ),
        },
        lessons: full.lessons.filter((lesson) => isShortS0(lesson.lessonId)),
      };

      const items = saveItems(first).map((item) =>
        item.skillId === "S0" ? { ...item, status: "done" as const } : item,
      );

      const started = items.find((item) => item.lessonId === "S1-0")?.id ?? "";

      const early = {
        area: "Life",
        lessons: 8,
        name: "early",
        round: 0,
        skillId: "early",
        weight: 5,
      };

      const graph = { skills: [early, ...first.graph.skills] };
      const input = { ...first, graph, items, startedItemIds: new Set([started]) };

      expect(findNextLesson(input)).toBe("S1-0");
    });
  });

  describe("through refreshes", () => {
    it("stays first when a lesson ahead of it was credited from another goal", () => {
      const prerequisites = new Map([["B", ["A"]]]);
      const before = plan({ A0: "A", A1: "A", B0: "B" }, { prerequisites });

      const items = key(before).map((item) =>
        item.lessonId === "A0" ? { ...item, status: "done" as const } : item,
      );

      const input = {
        ...before,
        items,
        startLessonId: "B0",
        startedItemIds: new Set(["lesson:B0"]),
      };

      for (const order of refreshes(input)) {
        expect(order.find((id) => id !== "A0")).toBe("B0");
      }
    });

    it("settles in one refresh when its started lesson was buried", () => {
      const before = plan(
        { A0: "A", B0: "B", C0: "C", D0: "D", E0: "E" },
        { prerequisites: new Map([["B", ["A"]]]) },
      );

      const input = {
        ...before,
        graph: inOrder(before, ["C", "D", "E", "A", "B"]),
        items: key({ ...before, startLessonId: null }),
        startLessonId: "B0",
        startedItemIds: new Set(["lesson:B0"]),
      };

      const [first, second] = refreshes(input);

      expect(first?.[0]).toBe("B0");
      expect(second).toStrictEqual(first);
    });

    it("keeps a lesson after what it builds on when lesson 1 moves past both", () => {
      const before = plan(
        { A0: "A", B0: "B", C0: "C", D0: "D", E0: "E", F0: "F" },
        { prerequisites: new Map([["F", ["D"]]]) },
      );

      const items = key(before).map((item) =>
        item.lessonId === "A0" ? { ...item, status: "done" as const } : item,
      );

      const input = {
        ...before,
        items,
        startLessonId: "E0",
        startedItemIds: new Set(["lesson:E0"]),
      };

      for (const order of refreshes(input, 3)) {
        expect(order).toStrictEqual(["A0", "B0", "C0", "E0", "D0", "F0"]);
      }
    });

    it("keeps untouched lessons behind a topic they now build on", () => {
      const items = key(plan({ A0: "A", B0: "B", C0: "C", D0: "D", E0: "E" }));

      const added = plan(
        { A0: "A", B0: "B", C0: "C", D0: "D", E0: "E", X0: "X" },
        { items, prerequisites: new Map([["A", ["X"]]]), startedItemIds: new Set(["lesson:D0"]) },
      );

      const input = { ...added, graph: inOrder(added, ["X", "A", "B", "C", "D", "E"]) };

      const [first, second] = refreshes(input);

      expect(first?.indexOf("X0")).toBeLessThan(first?.indexOf("A0") ?? -1);
      expect(second).toStrictEqual(first);
    });

    it("holds still when a started lesson shares its title", () => {
      const before = plan({ A0: "A", B0: "B" });
      const lessons = before.lessons.map((lesson) => ({ ...lesson, title: "Same" }));
      const items = key({ ...before, lessons, startLessonId: null });

      const input = {
        ...before,
        items,
        lessons,
        startLessonId: "B0",
        startedItemIds: new Set(["lesson:A0"]),
      };

      const [first, ...rest] = refreshes(input, 4);

      for (const order of rest) {
        expect(order).toStrictEqual(first);
      }
    });
  });
});
