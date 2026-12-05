import { type CourseLevel } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { type BuildPlanInput, buildPlan } from "./build-plan";
import { fromIsoDate, toIsoDate } from "./plan-calendar";
import { type ExistingPlanItem } from "./plan-items";
import { type PlanGraphSkill, parsePlanSettings } from "./plan-state";
import { type PlannerLesson } from "./plan-units";

const TODAY = fromIsoDate("2026-12-07");

/** Each situation is one written chapter of two lessons, in the graph's order. */
const SITUATIONS = ["menu", "sign", "bill", "weather", "station", "chat"];

function skill(skillId: string, attrs: Partial<PlanGraphSkill> = {}): PlanGraphSkill {
  return { area: null, lessons: 2, name: skillId, phase: 0, skillId, weight: null, ...attrs };
}

function chapterLessons(skillId: string): PlannerLesson[] {
  return [1, 2].map((index) => ({
    chapterId: `${skillId}-chapter`,
    lessonId: `${skillId}-${index}`,
    minutes: 4,
    skillIds: [skillId],
    title: `${skillId} ${index}`,
  }));
}

function languageInput(attrs: Partial<BuildPlanInput> = {}): BuildPlanInput {
  return {
    bands: new Map(SITUATIONS.map((skillId) => [skillId, "beginner"])),
    goal: { dailyMinutes: 8, kind: "language", targetDate: null },
    graph: {
      phases: [{ milestone: null, name: "Arrival" }],
      skills: SITUATIONS.map((skillId) => skill(skillId)),
    },
    items: [],
    lessons: SITUATIONS.flatMap((skillId) => chapterLessons(skillId)),
    mockMinutes: 150,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map(),
    readiness: new Map(),
    settings: parsePlanSettings({ startDate: toIsoDate(TODAY) }),
    today: TODAY,
    ...attrs,
  };
}

function conversation(spoken: readonly string[], attrs: Partial<BuildPlanInput> = {}) {
  return languageInput({ spokenSkillIds: new Set(spoken), ...attrs });
}

/** The plan's lessons still to study, in the order the learner meets them. */
function scheduledLessons(input: BuildPlanInput): string[] {
  return buildPlan(input)
    .items.filter((item) => item.kind === "lesson" && item.status === "todo")
    .toSorted((a, b) => (a.scheduledFor?.getTime() ?? 0) - (b.scheduledFor?.getTime() ?? 0))
    .flatMap((item) => (item.lessonId ? [item.lessonId] : []));
}

/** The order situations first appear in. */
function openingOrder(input: BuildPlanInput): string[] {
  return [...new Set(scheduledLessons(input).map((lessonId) => lessonId.split("-")[0] ?? ""))];
}

function doneItem(lessonId: string, skillId: string, position: number): ExistingPlanItem {
  return {
    chapterId: `${skillId}-chapter`,
    completedAt: TODAY,
    id: `item-${lessonId}`,
    kind: "lesson",
    lessonId,
    phase: 0,
    position,
    scheduledFor: TODAY,
    skillId,
    status: "done",
    titleSnapshot: lessonId,
  };
}

describe("a conversation-focused language plan", () => {
  it("opens the ready situations learners talk through before earlier reading and listening ones", () => {
    const balanced = openingOrder(languageInput());
    const talkFirst = openingOrder(conversation(["bill", "chat"]));

    expect(balanced).toStrictEqual(SITUATIONS);
    expect(talkFirst).toStrictEqual(["bill", "chat", "menu", "sign", "weather", "station"]);
    expect(scheduledLessons(conversation(["bill", "chat"]))[0]).toBe("bill-1");
  });

  it("keeps the other situations, tagged or not, in the order they had", () => {
    const talkFirst = openingOrder(conversation(["station"]));

    expect(talkFirst).toStrictEqual(["station", "menu", "sign", "bill", "weather", "chat"]);
  });

  it("never opens a spoken situation before the one it builds on", () => {
    const talkFirst = openingOrder(
      conversation(["bill", "chat"], { prerequisites: new Map([["bill", ["sign"]]]) }),
    );

    expect(talkFirst.indexOf("sign")).toBeLessThan(talkFirst.indexOf("bill"));
    expect(talkFirst[0]).toBe("chat");
  });

  it("moves a spoken situation only within its own band", () => {
    const bands = new Map<string, CourseLevel>([
      ...SITUATIONS.map((skillId) => [skillId, "beginner"] as const),
      ["chat", "intermediate"],
    ]);

    const talkFirst = openingOrder(conversation(["bill", "chat"], { bands }));

    expect(talkFirst).toStrictEqual(["bill", "menu", "sign", "weather", "station", "chat"]);
  });

  it("keeps the plan's pinned first lesson first", () => {
    const talkFirst = scheduledLessons(conversation(["bill", "chat"], { startLessonId: "sign-1" }));

    expect(talkFirst[0]).toBe("sign-1");
  });

  it("finishes a situation the learner started before a spoken one passes it", () => {
    const talkFirst = conversation(["chat"], {
      items: [doneItem("sign-1", "sign", 0)],
      startLessonId: null,
    });

    const lessons = scheduledLessons(talkFirst);

    expect(lessons).not.toContain("sign-1");
    expect(lessons.indexOf("sign-2")).toBeLessThan(lessons.indexOf("chat-1"));
  });

  it("lets a spoken situation pass only the chapters a course-ordered plan runs beside it", () => {
    const lessons = SITUATIONS.flatMap((skillId, position) =>
      chapterLessons(skillId).map((lesson, index) => ({
        ...lesson,
        courseOrder: { phase: 0, position: position * 2 + index },
      })),
    );

    expect(openingOrder(languageInput({ lessons }))).toStrictEqual(SITUATIONS);

    expect(openingOrder(conversation(["weather"], { lessons }))).toStrictEqual([
      "menu",
      "weather",
      "sign",
      "bill",
      "station",
      "chat",
    ]);

    expect(openingOrder(conversation(["chat"], { lessons }))).toStrictEqual([
      "menu",
      "sign",
      "bill",
      "chat",
      "weather",
      "station",
    ]);
  });
});
