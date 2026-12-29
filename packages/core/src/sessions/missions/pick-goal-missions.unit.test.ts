import { describe, expect, it } from "vitest";
import fixtures from "../../../fixtures/goal-next.json";
import { type PathItem } from "../../plans/path/path-item";
import { goalNextSchema } from "../../stops/goal-next-contract";
import { type MissionKind, type MissionPick } from "./catalog";
import { toGoalMission } from "./goal-mission-view";
import { type GoalMissionFacts, pickGoalMissions } from "./pick-goal-missions";

const GOAL_ID = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5001";
const CHAPTER_ID = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5401";

function outside(kind: MissionKind): MissionPick {
  return { anchor: {}, kind, opens: { kind: "buddy" }, total: 1 };
}

function readNext(state: keyof typeof fixtures) {
  return goalNextSchema.parse(fixtures[state]);
}

function pick(state: keyof typeof fixtures, facts: Partial<GoalMissionFacts> = {}) {
  return pickGoalMissions({
    items: [],
    next: readNext(state),
    outside: ["askBuddy", "weakSpot", "pronunciation"].map((kind) => outside(kind as MissionKind)),
    recentPicks: [],
    ...facts,
  });
}

function kinds(...input: Parameters<typeof pick>) {
  return pick(...input).map((mission) => mission.kind);
}

function pathLesson(lessonId: string): PathItem {
  return {
    chapterId: CHAPTER_ID,
    completedAt: null,
    facts: null,
    id: lessonId,
    key: `lesson:${lessonId}`,
    kind: "lesson",
    lessonId,
    lessons: 1,
    skillId: null,
    stageId: 1,
    status: "todo",
    title: "A lesson",
  };
}

describe(pickGoalMissions, () => {
  it("picks three from the current block, the day's Review and what's outside the path", () => {
    expect(kinds("set-to-play-closes-the-block")).toStrictEqual([
      "somethingNew",
      "practice",
      "pronunciation",
    ]);

    expect(kinds("mid-block-review-later")).toStrictEqual([
      "somethingNew",
      "review",
      "pronunciation",
    ]);

    expect(kinds("lesson-being-written")).toStrictEqual([
      "somethingNew",
      "challenge",
      "pronunciation",
    ]);

    expect(kinds("mock-next")[0]).toBe("mock");
  });

  it("offers only what's outside while the next lessons are prepared, and nothing once finished", () => {
    expect(kinds("preparing")).toStrictEqual(["pronunciation", "askBuddy", "weakSpot"]);
    expect(kinds("finished", { outside: [] })).toStrictEqual([]);
  });

  it("finishes a stage whose last one or two lessons are the learner's to start, never a whole one", () => {
    const left = ["5102", "5103"].map((end) =>
      pathLesson(`2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f${end}`),
    );

    const studied = { ...pathLesson(crypto.randomUUID()), status: "done" as const };

    expect(pick("mid-block-review-later", { items: [studied, ...left] })[0]).toMatchObject({
      anchor: { lessonIds: left.map((item) => item.lessonId) },
      kind: "finishChapter",
      total: 2,
    });

    const more = [studied, ...left, pathLesson(crypto.randomUUID())];

    expect(kinds("mid-block-review-later", { items: left })[0]).toBe("somethingNew");
    expect(kinds("mid-block-review-later", { items: more })[0]).toBe("somethingNew");
  });

  it("gives turns to what wasn't offered lately", () => {
    const recentPicks: MissionKind[][] = [["pronunciation"], ["weakSpot"]];

    expect(kinds("set-to-play-closes-the-block", { recentPicks })).toStrictEqual([
      "somethingNew",
      "practice",
      "askBuddy",
    ]);
  });

  it("orders the kinds already offered by the least recent", () => {
    const found = kinds("preparing", {
      outside: [
        outside("askBuddy"),
        outside("call"),
        outside("practice"),
        outside("pronunciation"),
      ],
      recentPicks: [["practice"], ["pronunciation"]],
    });

    expect(found).toStrictEqual(["call", "askBuddy", "pronunciation"]);
  });

  it("never offers the block's practice and a weak topic's on the same day", () => {
    const found = kinds("set-to-play-closes-the-block", { outside: [outside("weakSpot")] });

    expect(found).toStrictEqual(["somethingNew", "practice"]);
  });
});

describe(toGoalMission, () => {
  const review: MissionPick = { anchor: {}, kind: "review", total: 1 };

  function view(state: keyof typeof fixtures, { done = 0, mission = review } = {}) {
    return toGoalMission({ done, goalId: GOAL_ID, next: readNext(state), pick: mission });
  }

  it("opens the stop that completes it, and only once that stop can start", () => {
    expect(view("mid-block-review-later")).toStrictEqual({
      detail: { count: 8 },
      done: 0,
      kind: "review",
      status: "todo",
      total: 1,
    });

    expect(view("review-next")).toMatchObject({
      opens: { goalId: GOAL_ID, kind: "stop", stopKey: "review:2026-12-10" },
    });
  });

  it("opens a lesson already admitted when an earlier one needs another free start", () => {
    const next = readNext("lesson-held");

    if (next.status !== "study") {
      throw new Error("Expected a block to study");
    }

    const [admitted, held] = next.block.stops;

    if (!admitted || !held) {
      throw new Error("Expected two lessons");
    }

    next.block.stops = [held, admitted];

    const mission: MissionPick = { anchor: {}, kind: "somethingNew", total: 1 };

    expect(toGoalMission({ done: 0, goalId: GOAL_ID, next, pick: mission })).toMatchObject({
      opens: { kind: "stop", stopKey: admitted.key },
    });
  });

  it("leaves out a mission nothing can complete, and keeps one already done", () => {
    expect(view("first-block")).toBeNull();
    expect(view("first-block", { done: 1 })).toMatchObject({ done: 1, status: "done" });
  });
});
