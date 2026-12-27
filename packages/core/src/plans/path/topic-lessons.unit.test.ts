import { describe, expect, it } from "vitest";
import { type PlanGraph } from "./plan-state";
import { getStandInLessons } from "./plan-units";
import { getSpareLessons, keepTopicLessons } from "./topic-lessons";

function listIds(count: number) {
  return Array.from({ length: count }, (_, index) => `l${index + 1}`);
}

function topic(skillId: string, lessons: number): PlanGraph["skills"][number] {
  return { area: "English", lessons, name: skillId, round: 0, skillId, weight: null };
}

const GRAPH: PlanGraph = { skills: [topic("s1", 10), topic("s2", 12)] };
const EXAM_GRAPH: PlanGraph = { skills: [topic("s1", 4), topic("s2", 4)] };

function lesson(lessonId: string, position: number) {
  return {
    chapterId: "chapter",
    courseOrder: { position, round: 0 },
    lessonId,
    minutes: 4,
    skillIds: ["s1"],
    title: lessonId,
  };
}

describe(keepTopicLessons, () => {
  it("plans the lessons a learner finished, then a situation's next ones in course order up to its size", () => {
    const written = Array.from({ length: 14 }, (_, index) => lesson(`l${index + 1}`, index + 1));

    const kept = keepTopicLessons({
      graph: GRAPH,
      items: [{ lessonId: "l13", skillId: "s1", status: "done" }],
      lessons: written.toReversed(),
      settings: {},
    });

    expect(kept.map((each) => each.lessonId).toSorted()).toStrictEqual(
      ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8", "l9", "l13"].toSorted(),
    );
  });

  it("keeps a lesson the learner asked to go deeper with on top of the situation's size", () => {
    const written = Array.from({ length: 11 }, (_, index) => lesson(`l${index + 1}`, index + 1));

    const kept = keepTopicLessons({
      graph: GRAPH,
      items: [{ lessonId: "l1", skillId: "s1", status: "done" }],
      lessons: written,
      settings: {
        deepenings: [
          {
            anchorLessonId: "l1",
            id: "d",
            lessonIds: ["l11"],
            objective: "More",
            skillId: "s1",
            write: false,
          },
        ],
      },
    });

    expect(kept.map((each) => each.lessonId)).toStrictEqual(written.map((each) => each.lessonId));
  });

  it.each([
    ["a chapter two situations share", ["s1", "s2"]],
    ["a lesson linked to another situation since", ["s2"]],
  ])("counts a lesson finished under a situation for it, in %s", (_case, skillIds) => {
    const shared = Array.from({ length: 4 }, (_, index) => ({
      ...lesson(`l${index + 1}`, index + 1),
      skillIds,
    }));

    const kept = keepTopicLessons({
      graph: GRAPH,
      items: shared.map((each) => ({ lessonId: each.lessonId, skillId: "s1", status: "done" })),
      lessons: shared,
      settings: {},
    });

    const standIns = getStandInLessons({ lessons: kept, skills: GRAPH.skills });

    expect([standIns.get("s1"), standIns.get("s2")]).toStrictEqual([6, 12]);
  });

  it("takes the lessons a topic needs most when its course holds a whole unit on it", () => {
    const kept = keepTopicLessons({
      graph: EXAM_GRAPH,
      items: [{ lessonId: "l2", skillId: "s1", status: "done" }],
      lessons: listIds(20).map((id, index) => lesson(id, index)),
      orders: new Map([["s1", ["l12", "l11", "l15"]]]),
      settings: {},
      spare: getSpareLessons({ kind: "learn" }),
      startLessonId: "l19",
    });

    expect(kept.map((each) => each.lessonId)).toStrictEqual(["l2", "l11", "l12", "l19"]);
  });

  it("keeps a topic whole while it runs only a lesson or two over its size", () => {
    const lessons = listIds(6).map((id, index) => lesson(id, index));

    expect(
      keepTopicLessons({
        graph: EXAM_GRAPH,
        items: [],
        lessons,
        settings: {},
        spare: getSpareLessons({ kind: "learn" }),
      }),
    ).toStrictEqual(lessons);
  });

  it("keeps the topic's own lessons when one the learner added to it is finished", () => {
    const kept = keepTopicLessons({
      graph: EXAM_GRAPH,
      items: [{ lessonId: "l9", skillId: "s1", status: "done" }],
      lessons: listIds(9).map((id, index) => lesson(id, index)),
      settings: {
        deepenings: [
          {
            anchorLessonId: "l1",
            id: "d",
            lessonIds: ["l9"],
            objective: "More",
            skillId: "s1",
            write: false,
          },
        ],
      },
      spare: getSpareLessons({ kind: "learn" }),
    });

    expect(kept.map((each) => each.lessonId)).toStrictEqual(["l1", "l2", "l3", "l4", "l9"]);
  });

  it("leaves no topic waiting for lessons nobody will write after a chapter two topics share is cut", () => {
    const graph = { skills: [topic("s1", 1), topic("s2", 3)] };

    const kept = keepTopicLessons({
      graph,
      items: [],
      lessons: listIds(5).map((id, index) => ({
        ...lesson(id, index),
        chapterId: index < 2 ? "shared" : "own",
        skillIds: index < 2 ? ["s1", "s2"] : ["s1"],
      })),
      settings: {},
      spare: getSpareLessons({ kind: "learn" }),
    });

    expect(getStandInLessons({ lessons: kept, skills: graph.skills })).toStrictEqual(
      new Map([
        ["s1", 0],
        ["s2", 0],
      ]),
    );
  });
});
