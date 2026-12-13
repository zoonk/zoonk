import { describe, expect, it } from "vitest";
import { type BuildPathInput, buildPath } from "./build-path";
import { parsePlanSettings } from "./plan-state";

const SKILL_LESSONS = [25, 15, 25, 15];

/** Before the graph gains S0 this plan opens with S1; after, with S0. */
const WRITTEN = "S1-0";

function shortExam({
  focusAreas = [],
  kind = "learn",
  phases = [0, 0, 0, 0],
  prerequisites = new Map(),
  startLessonId = null,
  withoutFirst = false,
}: {
  focusAreas?: string[];
  kind?: "exam" | "learn";
  /** Each skill's phase, in `SKILL_LESSONS` order. */
  phases?: number[];
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  startLessonId?: string | null;
  /** The graph as it was before S0 joined it. */
  withoutFirst?: boolean;
}): BuildPathInput {
  const skills = [
    ...SKILL_LESSONS.map((lessons, index) => ({
      area: "Life",
      lessons,
      phase: phases[index] ?? 0,
      skillId: `S${index}`,
    })).filter((skill) => !withoutFirst || skill.skillId !== "S0"),
    ...focusAreas.map((area) => ({ area, lessons: 15, phase: 0, skillId: `${area}-skill` })),
  ].map((skill) => ({ ...skill, name: skill.skillId, weight: 5 }));

  return {
    goal: { kind },
    graph: {
      phases: [
        { milestone: null, name: "Basics" },
        { milestone: null, name: "Exam" },
      ],
      skills,
    },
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

describe("the lesson written to open the plan", () => {
  it("stays first once the graph gains a skill ahead of it, and the plan covers the same lessons", () => {
    expect(listLessons(shortExam({ withoutFirst: true }))[0]).toBe(WRITTEN);

    const reordered = listLessons(shortExam({}));
    const kept = listLessons(shortExam({ startLessonId: WRITTEN }));

    expect(reordered[0]).not.toBe(WRITTEN);
    expect(kept[0]).toBe(WRITTEN);
    expect(kept.toSorted()).toStrictEqual(reordered.toSorted());
  });

  it("never jumps its own skill's earlier lessons", () => {
    const lessons = listLessons(shortExam({ startLessonId: "S0-3" }));

    expect(lessons.slice(0, 4)).toStrictEqual(["S0-0", "S0-1", "S0-2", "S0-3"]);
  });

  it("never jumps an earlier phase", () => {
    const lessons = listLessons(shortExam({ phases: [0, 0, 1, 1], startLessonId: "S2-0" }));

    expect(lessons[0]).toBe("S0-0");
  });

  it("comes after a skill it builds on", () => {
    const lessons = listLessons(
      shortExam({ prerequisites: new Map([["S1", ["S0"]]]), startLessonId: WRITTEN }),
    );

    expect(lessons[0]).toBe("S0-0");
  });

  it("comes after a skill it builds on in a plan with no exam", () => {
    const exam = shortExam({ prerequisites: new Map([["S2", ["S1"]]]), startLessonId: "S2-0" });

    const lessons = listLessons({ ...exam, goal: { kind: "learn" } });

    expect(lessons.indexOf("S1-0")).toBeLessThan(lessons.indexOf("S2-0"));
  });

  it("follows the learner's exam focus area", () => {
    const lessons = listLessons(
      shortExam({ focusAreas: ["Earth"], kind: "exam", startLessonId: WRITTEN }),
    );

    expect(lessons[0]).toBe("Earth-skill-0");
  });
});
