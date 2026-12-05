import { describe, expect, it } from "vitest";
import { type BlockCapsule, getBlockItemIds, toBlockPayload } from "./block-payload";
import { getPracticeShare } from "./practice-share";
import {
  type PlannedCheckpoint,
  type PlannedLesson,
  type SessionBuildInput,
  buildSessionBlocks,
} from "./session-builder";

function capsule(key: string, questions = 3): BlockCapsule {
  return {
    format: "rapidFire",
    itemIds: Array.from({ length: questions }, (_, index) => `${key}-q${index}`),
    key,
    lessonId: key,
    skillIds: [`${key}-skill`],
    title: key,
  };
}

function lesson(id: string, minutes: number): PlannedLesson {
  return {
    canDo: `You'll do ${id}`,
    chapterId: null,
    lessonId: id,
    minutes,
    planItemId: `plan-${id}`,
    planSkillId: `plan-${id}-skill`,
    skillIds: [`${id}-skill`],
    title: id,
  };
}

const practice = Array.from({ length: 12 }, (_, index) => ({
  itemId: `p${index}`,
  skillId: `s${index % 3}`,
}));

const boss: PlannedCheckpoint = {
  itemIds: Array.from({ length: 10 }, (_, index) => `boss-q${index}`),
  kind: "boss",
  minutes: 15,
  mock: false,
  passMark: 7,
  phase: 1,
  planItemId: "plan-boss",
  rematch: false,
  skillIds: ["s0"],
  timeLimitMinutes: null,
  title: "Phase 2 boss",
};

function getScoring(input: SessionBuildInput) {
  return buildSessionBlocks(input).blocks.map((block) => [block.kind, block.payload.netScored]);
}

const baseInput: SessionBuildInput = {
  capsules: [capsule("a"), capsule("b"), capsule("c")],
  checkpoints: [],
  dailyMinutes: 45,
  freshStart: null,
  lessons: [lesson("l1", 14), lesson("l2", 10), lesson("l3", 10)],
  netScored: false,
  placementItemIds: [],
  practice,
  practiceShare: 0.2,
  produces: [],
  reviewPlanItemId: null,
  topics: new Map([
    ["s0", { area: "Math", name: "Functions" }],
    ["s1", { area: "Math", name: "Percentages" }],
    ["s2", { area: "Science", name: "Ecology" }],
  ]),
};

function getFullReview(input: SessionBuildInput) {
  return buildSessionBlocks(input).blocks.find((block) => block.kind === "practice")?.payload;
}

describe(buildSessionBlocks, () => {
  const putOffDay = {
    ...baseInput,
    capsules: [],
    checkpoints: [boss],

    lastSessionChallenges: new Map([["plan-boss", false]]),
    lessons: [lesson("l1", 15)],
    planItems: [
      { id: "plan-boss", kind: "boss" as const, position: 0, status: "todo" as const },
      { id: "plan-l1", kind: "lesson" as const, position: 1, status: "todo" as const },
    ],
    practice: [],
  };

  it.each([
    [15, ["plan-l1"]],
    [45, ["plan-l1", "plan-boss"]],
  ])("puts a challenge put off yesterday after a %i-minute day's lessons", (minutes, day) => {
    const built = buildSessionBlocks({ ...putOffDay, dailyMinutes: minutes });

    expect(built.blocks.map((block) => block.payload.planItemId)).toStrictEqual(day);
  });

  it("puts every challenge after the lessons once one was put off", () => {
    const built = buildSessionBlocks({
      ...putOffDay,
      checkpoints: [{ ...boss, planItemId: "plan-rematch", rematch: true }, boss],
      dailyMinutes: 15,
    });

    expect(built.blocks.map((block) => block.payload.planItemId)).toStrictEqual(["plan-l1"]);
  });

  it("keeps a duel the learner started in that session leading", () => {
    const built = buildSessionBlocks({
      ...putOffDay,
      checkpoints: [{ ...boss, planItemId: "plan-rematch", rematch: true }, boss],
      dailyMinutes: 15,
      lastSessionChallenges: new Map([
        ["plan-boss", false],
        ["plan-rematch", true],
      ]),
    });

    expect(built.blocks.map((block) => block.payload.planItemId)).toStrictEqual(["plan-rematch"]);
  });

  it("puts a challenge put off yesterday after its own lesson and the lessons past it", () => {
    const built = buildSessionBlocks({
      ...putOffDay,
      dailyMinutes: 30,
      lessons: [lesson("l1", 15), lesson("l2", 15)],
      planItems: [
        { id: "plan-l1", kind: "lesson", position: 0, status: "todo" },
        { id: "plan-boss", kind: "boss", position: 1, status: "todo" },
        { id: "plan-l2", kind: "lesson", position: 2, status: "todo" },
      ],
    });

    expect(built.blocks.map((block) => block.payload.planItemId)).toStrictEqual([
      "plan-l1",
      "plan-l2",
    ]);
  });

  it("leads with a challenge put off yesterday once no lessons are left, even past the day's time", () => {
    const built = buildSessionBlocks({ ...putOffDay, dailyMinutes: 10, lessons: [] });

    expect(built.blocks.map((block) => block.payload.planItemId)).toStrictEqual(["plan-boss"]);
    expect(built.plannedMinutes).toBe(15);
  });

  it("keeps a reached challenge within the time left on a started day", () => {
    const built = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      checkpoints: [boss],
      dailyMinutes: 30,

      lessons: [lesson("l1", 4)],
      planItems: [
        { id: "plan-l0", kind: "lesson", position: 0, status: "done" },
        { id: "plan-boss", kind: "boss", position: 1, status: "todo" },
        { id: "plan-l1", kind: "lesson", position: 2, status: "todo" },
      ],
      practice: [],
      usedMinutes: 25,
    });

    expect(built.blocks.map((block) => block.lessonId)).toStrictEqual(["l1"]);
    expect(built.plannedMinutes).toBeLessThanOrEqual(5);
  });

  it.each([
    ["new", { reviewPlanItemId: "review-1" }],
    ["new", { fullReviewSkillIds: ["s0"] }],
    ["new", { fullReviewSkillIds: ["s0", "uncovered"] }],
    ["put off yesterday", { reviewPlanItemId: "review-1" }],
    ["put off yesterday", { fullReviewSkillIds: ["s0"] }],
  ])("offers no %s phase challenge on a review day: %j", (history, review) => {
    const built = buildSessionBlocks({
      ...baseInput,
      checkpoints: [boss],
      lastSessionChallenges: new Map(history === "new" ? [] : [["plan-boss", false]]),
      planItems: [
        { id: "plan-l0", kind: "lesson", position: 0, status: "done" },
        { id: "plan-boss", kind: "boss", position: 1, status: "todo" },
      ],
      ...review,
    });

    expect(built.blocks.some((block) => block.kind === "checkpoint")).toBe(false);
    expect(built.blocks.some((block) => block.kind === "learn")).toBe(false);
  });

  it("funds only one of two reached 15-minute challenges on a 20-minute day", () => {
    const built = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      checkpoints: [boss, { ...boss, phase: 2, planItemId: "second" }],
      dailyMinutes: 20,

      lessons: [],
      practice: [],
    });

    expect(built.blocks.filter((block) => block.kind === "checkpoint")).toHaveLength(1);
    expect(built.plannedMinutes).toBeLessThanOrEqual(20);
  });

  it("keeps one oversized challenge alone, ahead of placement and reinforcement", () => {
    const built = buildSessionBlocks({
      ...baseInput,
      checkpoints: [{ ...boss, minutes: 15, reinforcement: [lesson("r", 3)], rematch: true }],
      dailyMinutes: 10,
      placementItemIds: ["placement"],
    });

    expect(built.blocks.map((block) => block.kind)).toStrictEqual(["checkpoint"]);
    expect(built.plannedMinutes).toBe(15);
  });

  it("funds a first duel before a put-off rematch", () => {
    const built = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      checkpoints: [
        {
          ...boss,
          minutes: 20,
          reinforcement: [lesson("rematch-reinforcement", 3)],
          rematch: true,
        },
        { ...boss, minutes: 20, phase: 2, planItemId: "first-duel" },
      ],
      dailyMinutes: 30,

      lessons: [],
      practice: [],
    });

    expect(
      built.blocks
        .filter((block) => block.kind === "checkpoint")
        .map((block) => block.payload.planItemId),
    ).toStrictEqual(["first-duel"]);

    expect(built.blocks.some((block) => block.lessonId === "rematch-reinforcement")).toBe(false);
  });

  it("builds an easy start, the hard middle and fits the day", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks(baseInput);

    expect(
      blocks.map((block) => [block.kind, block.lessonId, block.estimatedMinutes]),
    ).toStrictEqual([
      ["review", null, 7],
      ["learn", "l1", 14],
      ["learn", "l2", 10],
      ["practice", null, 14],
    ]);

    expect(plannedMinutes).toBe(45);
    expect(blocks[1]?.canDo).toBe("You'll do l1");
    expect(blocks[1]?.payload.planItemId).toBe("plan-l1");

    expect(blocks[3]?.payload.drills).toStrictEqual([]);

    expect(blocks[3]?.payload.itemIds).toStrictEqual([
      "p0",
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
      "p6",
      "p7",
      "p8",
    ]);
  });

  it("opens the first week's sessions with a few placement questions, even without capsules", () => {
    const withCapsules = buildSessionBlocks({ ...baseInput, placementItemIds: ["p1", "p2"] });

    expect(withCapsules.blocks[0]).toMatchObject({
      kind: "review",
      payload: { placementItemIds: ["p1", "p2"] },
    });

    expect(
      getBlockItemIds(withCapsules.blocks[0]?.payload ?? toBlockPayload({})).slice(0, 2),
    ).toStrictEqual(["p1", "p2"]);

    const onlyPlacement = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      placementItemIds: ["p1"],
    });

    expect(onlyPlacement.blocks[0]).toMatchObject({
      kind: "review",
      payload: { capsules: [], placementItemIds: ["p1"] },
    });
  });

  it("makes a welcome back lighter, with fewer reviews", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      freshStart: "welcomeBack",
    });

    expect(blocks[0]?.payload.capsules.map((item) => item.key)).toStrictEqual(["a"]);
    expect(plannedMinutes).toBeLessThanOrEqual(20);
    expect(blocks.some((block) => block.kind === "learn")).toBe(true);
  });

  it("puts reinforcement before its funded rematch and continues with lessons", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      checkpoints: [{ ...boss, reinforcement: [lesson("r1", 3), lesson("r2", 3)] }],
    });

    expect(blocks.map((block) => [block.kind, block.lessonId])).toStrictEqual([
      ["review", null],
      ["learn", "r1"],
      ["learn", "r2"],
      ["checkpoint", null],
      ["learn", "l1"],
      ["practice", null],
    ]);

    expect(blocks[1]?.payload.reinforcement).toBe(true);

    expect(blocks[3]?.payload.checkpoint).toStrictEqual({
      kind: "boss",
      mock: false,
      passMark: 7,
      phase: 1,
      rematch: false,
      timeLimitMinutes: null,
    });
  });

  it("walks lessons and challenges in plan order without waiting for a challenge", () => {
    const lessons = [lesson("l1", 5), lesson("l2", 5), lesson("l3", 5)];
    const order = ["plan-l1", "plan-boss", "plan-l2", "plan-l3"];

    const { blocks } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      checkpoints: [boss],

      lessons,
      planItems: order.map((id, position) => ({
        id,
        kind: id === "plan-boss" ? "boss" : "lesson",
        position,
        status: "todo",
      })),
      practice: [],
    });

    expect(blocks.map((block) => block.payload.planItemId)).toStrictEqual(order);
  });

  it("passes over a challenge that does not fit and continues with the next phase", () => {
    const lessons = [lesson("l1", 10), lesson("l2", 10)];
    const order = ["plan-l1", "plan-boss", "plan-l2"];

    const { blocks } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      checkpoints: [boss],
      dailyMinutes: 20,

      lessons,
      planItems: order.map((id, position) => ({
        id,
        kind: id === "plan-boss" ? "boss" : "lesson",
        position,
        status: "todo",
      })),
      practice: [],
    });

    expect(blocks.map((block) => block.payload.planItemId)).toStrictEqual(["plan-l1", "plan-l2"]);
  });

  it("never holds new lessons back on a rematch, so a lost boss locks nothing", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      checkpoints: [{ ...boss, reinforcement: [lesson("r1", 3), lesson("r2", 3)], rematch: true }],
    });

    expect(blocks.map((block) => block.lessonId).filter(Boolean)).toStrictEqual(["r1", "r2", "l1"]);
  });

  it("gives a planned review day to reviews and practice, without new lessons", () => {
    const { blocks } = buildSessionBlocks({ ...baseInput, reviewPlanItemId: "plan-review" });

    const practiced = blocks.filter((block) => block.kind === "practice");

    expect(blocks.map((block) => block.kind)).toStrictEqual(["review", "practice", "practice"]);
    expect(practiced.every((block) => block.payload.planItemId === "plan-review")).toBe(true);
    expect(practiced.flatMap((block) => block.payload.itemIds)).toHaveLength(12);
  });

  it("uses only the remaining time for practice when a spare review shares the day with strategy", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      allowsReviewLessons: true,
      capsules: [],
      dailyMinutes: 18,
      lessons: [lesson("strategy", 14)],
      reviewPlanItemId: "plan-review",
    });

    expect(blocks.map((block) => block.kind)).toStrictEqual(["learn", "practice"]);
    expect(blocks[0]?.lessonId).toBe("strategy");
    expect(blocks[1]?.payload.planItemId).toBe("plan-review");
    expect(plannedMinutes).toBeLessThanOrEqual(18);
  });

  it("gives a day whose mock the learner's plan doesn't include to a full review of every skill", () => {
    const pool = Array.from({ length: 30 }, (_, index) => ({
      itemId: `p${index}`,
      skillId: `s${index % 6}`,
    }));

    const skills = ["s0", "s1", "s2", "s3", "s4", "s5"];

    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      dailyMinutes: 30,
      fullReviewSkillIds: skills,
      practice: pool,
    });

    expect(blocks.map((block) => block.kind)).toStrictEqual(["review", "practice"]);
    expect(plannedMinutes).toBeGreaterThanOrEqual(28);

    const review = blocks[1]?.payload;

    expect(review).toMatchObject({ fullReview: true, planItemId: null });
    expect(new Set(review?.skillIds)).toStrictEqual(new Set(skills));
  });

  it("counts the skills the day's quick review asks toward its full review", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      dailyMinutes: 30,
      fullReviewSkillIds: ["s0", "s1", "s2", "a-skill"],
    });

    expect(blocks.map((block) => block.kind)).toStrictEqual(["review", "practice"]);
    expect(blocks[1]?.payload.fullReview).toBe(true);
  });

  it("doesn't call a day's practice a full review when it can't ask every skill", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      dailyMinutes: 30,
      fullReviewSkillIds: ["s0", "s1", "s2", "s9"],
    });

    expect(blocks.map((block) => block.kind)).toStrictEqual(["review", "practice", "practice"]);
    expect(blocks.some((block) => block.payload.fullReview)).toBe(false);
  });

  describe("a full review on a day with little time", () => {
    const skills = Array.from({ length: 11 }, (_, index) => `t${index}`);

    const pool = Array.from({ length: 33 }, (_, index) => ({
      itemId: `t-q${index}`,
      skillId: `t${index % 11}`,
    }));

    const fullReviewDay: SessionBuildInput = {
      ...baseInput,
      capsules: [capsule("a")],
      dailyMinutes: 25,

      fullReviewSkillIds: skills,
      practice: pool,
    };

    it("keeps the day before's full review whole on a welcome back", () => {
      const review = getFullReview({ ...fullReviewDay, freshStart: "welcomeBack" });

      expect(review?.fullReview).toBe(true);
      expect(new Set(review?.skillIds)).toStrictEqual(new Set(skills));
    });

    it("asks every skill once when the day's minutes hold fewer questions", () => {
      const review = getFullReview({ ...fullReviewDay, dailyMinutes: 10 });

      expect(review?.fullReview).toBe(true);
    });
  });

  it("scores mixed practice net for exams where a wrong answer cancels a right one", () => {
    expect(getScoring({ ...baseInput, reviewPlanItemId: "plan-review" })).toStrictEqual([
      ["review", false],
      ["practice", false],
      ["practice", false],
    ]);

    expect(
      getScoring({ ...baseInput, netScored: true, reviewPlanItemId: "plan-review" }),
    ).toStrictEqual([
      ["review", false],
      ["practice", true],
      ["practice", true],
    ]);
  });

  it("still offers the next lesson when it's longer than the day's room", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 10,

      lessons: [lesson("long", 12)],
    });

    expect(blocks.map((block) => block.lessonId)).toStrictEqual(["long"]);
  });

  it("gives lessons the practice time a day has no questions for, so it doesn't come up short", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 30,

      lessons: Array.from({ length: 10 }, (_, index) => lesson(`l${index}`, 3)),
      practice: [],
      practiceShare: 0.5,
    });

    expect(blocks.every((block) => block.kind === "learn")).toBe(true);
    expect(plannedMinutes).toBe(30);
  });

  it("gives practice the lessons' time on a day with no new lesson left, so it isn't empty", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 30,

      lessons: [],
      practice: Array.from({ length: 30 }, (_, index) => ({
        itemId: `p${index}`,
        skillId: `s${index % 3}`,
      })),
      practiceShare: 0.6,
    });

    expect(blocks.map((block) => [block.kind, block.estimatedMinutes])).toStrictEqual([
      ["practice", 15],
      ["practice", 15],
    ]);

    expect(plannedMinutes).toBe(30);
  });

  it("keeps the time of lessons still being written free when practice takes the rest of the day", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 30,

      lessons: [lesson("l1", 3)],
      practice: Array.from({ length: 30 }, (_, index) => ({
        itemId: `p${index}`,
        skillId: `s${index % 3}`,
      })),
      unwritten: [{ minutes: 12, position: 0 }],
    });

    expect(blocks.some((block) => block.kind === "practice")).toBe(true);
    expect(plannedMinutes).toBe(30);
    expect(blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0)).toBe(18);
  });

  it("keeps the time of lessons still being written free when review takes the rest of the day", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: Array.from({ length: 12 }, (_, index) => capsule(`c${index}`)),
      dailyMinutes: 30,

      lessons: [],
      practice: [],
      unwritten: [{ minutes: 18, position: 0 }],
    });

    expect(blocks.map((block) => block.kind)).toStrictEqual(["review"]);
    expect(plannedMinutes).toBe(30);
    expect(blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0)).toBeLessThanOrEqual(12);
  });

  it("gives the written lessons before an unwritten one the day first, and it only what's left", () => {
    const planItems = [
      { id: "plan-earlier", kind: "lesson" as const, position: 1, status: "todo" as const },
      { id: "plan-after", kind: "lesson" as const, position: 12, status: "todo" as const },
    ];

    const day = (unwritten: { minutes: number; position: number }) =>
      buildSessionBlocks({
        ...baseInput,
        capsules: [capsule("a", 1)],
        dailyMinutes: 25,
        freshStart: "welcomeBack",
        lessons: [lesson("earlier", 8), lesson("after", 3)],
        planItems,
        practice: [],
        unwritten: [unwritten],
      });

    const later = day({ minutes: 12.5, position: 9 });

    expect(later.blocks.map((block) => [block.kind, block.lessonId])).toStrictEqual([
      ["review", null],
      ["learn", "earlier"],
    ]);

    expect(later.plannedMinutes).toBe(10);

    const next = day({ minutes: 12.5, position: 0 });

    expect(next.blocks.map((block) => block.kind)).toStrictEqual(["review"]);
    expect(next.plannedMinutes).toBe(10);
  });

  it("holds the minutes a due subject's unwritten lesson needs after the written one before it", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 10,
      lessons: [lesson("reading", 6)],
      planItems: [{ id: "plan-reading", kind: "lesson", position: 1, status: "todo" }],
      practice: [],
      unwritten: [{ minutes: 4, position: 2 }],
    });

    expect(blocks.map((block) => [block.kind, block.estimatedMinutes])).toStrictEqual([
      ["learn", 6],
    ]);

    expect(plannedMinutes).toBe(10);
  });

  it("splits a long day's practice into short blocks without splitting a set", () => {
    const sets = Array.from({ length: 4 }, (_set, set) =>
      Array.from({ length: 3 }, (_item, index) => ({
        itemId: `set${set}-q${index}`,
        setId: `set${set}`,
        skillId: `s${set}`,
      })),
    ).flat();

    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 120,
      lessons: [],
      practice: [
        ...sets,
        ...Array.from({ length: 80 }, (_, index) => ({
          itemId: `p${index}`,
          skillId: `s${index % 3}`,
        })),
      ],
      practiceShare: 0.6,
    });

    const sizes = blocks.map((block) => getBlockItemIds(block.payload).length);

    expect(blocks.every((block) => block.kind === "practice")).toBe(true);
    expect(blocks.every((block) => block.estimatedMinutes <= 15)).toBe(true);
    expect(blocks[0]?.payload.drills).toStrictEqual([]);
    expect(blocks.slice(1).every((block) => block.payload.drills.length === 0)).toBe(true);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(79);
    expect(plannedMinutes).toBe(119);

    expect(
      blocks.every((block) => {
        const setIds = new Set(
          sets
            .filter((item) => block.payload.itemIds.includes(item.itemId))
            .map((item) => item.setId),
        );

        return [...setIds].every((setId) =>
          sets
            .filter((item) => item.setId === setId)
            .every((item) => block.payload.itemIds.includes(item.itemId)),
        );
      }),
    ).toBe(true);
  });

  it("names each practice block's main areas and its topics, the ones it asks most first", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 30,

      lessons: [],
      practice: [
        "s1",
        "s0",
        "s1",
        "s0",
        "s1",
        "s0",
        "s1",
        "s2",
        "s2",
        "s1",
        "s2",
        "s2",
        "s2",
        "s2",
        "s2",
        "s2",
        "s2",
        "s2",
        "s1",
        "s1",
      ].map((skillId, index) => ({ itemId: `q${index}`, skillId })),
      practiceShare: 0.6,
    });

    expect(blocks.map(({ payload }) => [payload.areas, payload.topics])).toStrictEqual([
      [["Math"], ["Percentages", "Functions", "Ecology"]],
      [["Science"], ["Ecology", "Percentages"]],
    ]);
  });

  it("names a block after a second area only when it asks at least half as much there", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      capsules: [],
      dailyMinutes: 15,

      lessons: [],
      practice: ["s0", "s0", "s0", "s1", "s2", "s2", "s2", "s2", "s1", "s1"].map(
        (skillId, index) => ({ itemId: `q${index}`, skillId }),
      ),
      practiceShare: 0.6,
    });

    expect(blocks.map(({ payload }) => payload.areas)).toStrictEqual([["Math", "Science"]]);
  });

  it("asks a question set whole or leaves it for another day, never cut", () => {
    const passage = Array.from({ length: 4 }, (_, index) => ({
      itemId: `passage-q${index}`,
      setId: "passage",
      skillId: "s0",
    }));

    const withSet = {
      ...baseInput,
      capsules: [],

      lessons: [],
      practice: [practice[0], ...passage, practice[1], practice[2]].filter(
        (item) => item !== undefined,
      ),
    };

    const getAsked = (minutes: number) =>
      buildSessionBlocks({ ...withSet, dailyMinutes: minutes }).blocks.find(
        (block) => block.kind === "practice",
      )?.payload.itemIds;

    expect(getAsked(6)).toStrictEqual(["p0", "p1", "p2"]);

    expect(getAsked(9)).toStrictEqual(["p0", ...passage.map((item) => item.itemId), "p1"]);
  });
});

describe("a long day's practice in three-question sets", () => {
  const sets = Array.from({ length: 40 }, (_set, set) =>
    [0, 1, 2].map((index) => ({
      itemId: `set${set}-q${index}`,
      setId: `set${set}`,
      skillId: `s${set % 3}`,
    })),
  ).flat();

  it.each([
    { dailyMinutes: 60, most: 60 },
    { dailyMinutes: 120, most: 120 },
  ])(
    "plans no more than $most minutes for a $dailyMinutes-minute day, keeping each set whole",
    ({ dailyMinutes, most }) => {
      const { blocks, plannedMinutes } = buildSessionBlocks({
        ...baseInput,
        capsules: [],
        dailyMinutes,

        lessons: [],
        practice: sets,
        practiceShare: 0.6,
      });

      const setsByBlock = blocks.map(
        (block) => new Set(block.payload.itemIds.map((itemId) => itemId.split("-")[0])),
      );

      expect(plannedMinutes).toBeLessThanOrEqual(most);
      expect(plannedMinutes).toBeGreaterThan(most - 5);

      expect(
        blocks.every((block) => block.payload.itemIds.length % 3 === 0) &&
          setsByBlock.every((ids, index) =>
            setsByBlock.every(
              (other, at) => at === index || [...ids].every((id) => !other.has(id)),
            ),
          ),
      ).toBe(true);
    },
  );
});

describe(getPracticeShare, () => {
  it("keeps practice small during the basics and grows it with the plan", () => {
    expect(getPracticeShare({ daysToExam: null, planProgress: 0.05 })).toBe(0.1);
    expect(getPracticeShare({ daysToExam: null, planProgress: 0.5 })).toBeCloseTo(0.35);
  });

  it("grows most before an exam", () => {
    expect(getPracticeShare({ daysToExam: 20, planProgress: 0.5 })).toBeCloseTo(0.55);
    expect(getPracticeShare({ daysToExam: 5, planProgress: 0.05 })).toBe(0.6);
  });

  it("adds an exam's essay after practice when the day has room, keeping the day's time", () => {
    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...baseInput,
      dailyMinutes: 60,
      produces: [
        {
          minutes: 20,
          skillId: "s-essay",
          taskKey: "essay-1",
          title: "Intervention proposal",
          unit: "answer",
        },
      ],
    });

    const kinds = blocks.map((block) => block.kind);

    expect(kinds.at(-1)).toBe("produce");
    expect(blocks.at(-1)?.payload.writing?.taskKey).toBe("essay-1");
    expect(plannedMinutes).toBeLessThanOrEqual(60 + 14);
  });
});

describe("filling ordinary study days", () => {
  const empty = {
    ...baseInput,
    capsules: [],
    dailyMinutes: 100,

    lessons: [],
    practice: [],
  };

  it("fills practice's unused time with the next written lessons", () => {
    const result = buildSessionBlocks({
      ...empty,
      fillLessons: Array.from({ length: 12 }, (_, i) => lesson(`later-${i}`, 10)),
      lessons: [lesson("first", 10)],
      practiceShare: 0.6,
    });

    expect(result.blocks).toHaveLength(10);
    expect(result.plannedMinutes).toBe(100);
  });

  it("gives a mock day only its mock, even with time left for other work", () => {
    const mock: PlannedCheckpoint = { ...boss, kind: "weekly", minutes: 40, mock: true };

    const result = buildSessionBlocks({
      ...baseInput,
      checkpoints: [mock, boss],
      dailyMinutes: 120,
      fillLessons: [lesson("later", 10)],
      mockReplacesDay: true,
      produces: [
        { minutes: 20, skillId: "s-essay", taskKey: "essay-1", title: "Essay", unit: "answer" },
      ],
    });

    expect(
      result.blocks.map((block) => [block.kind, block.payload.checkpoint?.mock]),
    ).toStrictEqual([["checkpoint", true]]);

    expect(result.plannedMinutes).toBe(40);
  });

  it("reserves the day for a longer whole answer", () => {
    const result = buildSessionBlocks({
      ...baseInput,
      dailyMinutes: 15,
      produces: [{ minutes: 105, taskKey: "essay-1", title: "Essay", unit: "answer" }],
    });

    expect(result.plannedMinutes).toBe(105);
    expect(result.blocks).toMatchObject([{ estimatedMinutes: 105, kind: "produce" }]);
  });

  it.each([
    { dailyMinutes: 20, kinds: ["produce"] },
    { dailyMinutes: 25, kinds: ["learn", "produce"] },
  ])(
    "keeps the writing task on a $dailyMinutes-minute day with a pending redo",
    ({ dailyMinutes, kinds }) => {
      const day = "2026-09-30";

      const result = buildSessionBlocks({
        ...empty,
        askedRedos: {
          day,
          entries: [
            {
              block: {
                canDo: null,
                estimatedMinutes: 5,
                kind: "learn",
                lessonId: "redo-lesson",
                payload: toBlockPayload({ lessonRedoId: "redo", returning: "asked" }),
              },
              from: day,
              id: "redo",
              lessonId: "redo-lesson",
              minutes: 5,
              status: "pending",
            },
          ],
          items: [],
          shape: { events: [], minutes: dailyMinutes, open: true, share: 1 },
        },
        dailyMinutes,
        produces: [{ minutes: 20, taskKey: "essay-1", title: "Essay", unit: "answer" }],
      });

      expect(result.blocks.map(({ kind }) => kind)).toStrictEqual(kinds);
      expect(result.plannedMinutes).toBe(dailyMinutes);
    },
  );

  it("puts lessons before practice on a class test's only day, which shares its short mock", () => {
    const result = buildSessionBlocks({
      ...empty,
      checkpoints: [{ ...boss, kind: "weekly", mock: true }],
      fillLessons: [lesson("later", 10)],
      lessons: [lesson("first", 10)],
      mockReplacesDay: false,
      practice,
    });

    expect(result.blocks.map((block) => [block.kind, block.lessonId])).toStrictEqual([
      ["learn", "first"],
      ["learn", "later"],
      ["practice", null],
      ["practice", null],
      ["checkpoint", null],
    ]);
  });

  it("keeps a healthy question bank's actual practice before filling", () => {
    const result = buildSessionBlocks({
      ...empty,
      dailyMinutes: 20,
      fillLessons: [lesson("later", 10)],
      lessons: [lesson("first", 10)],
      practice: Array.from({ length: 20 }, (_, i) => ({
        itemId: `question-${i}`,
        skillId: "skill",
      })),
      practiceShare: 0.5,
    });

    expect(result.blocks.map((block) => block.kind)).toStrictEqual(["learn", "practice"]);
  });

  it("never adds a second first-lesson overflow", () => {
    const result = buildSessionBlocks({
      ...empty,
      dailyMinutes: 10,
      fillLessons: [lesson("second", 6)],
      lessons: [lesson("first", 6)],
    });

    expect(result.blocks.map((block) => block.lessonId)).toStrictEqual(["first"]);
    expect(result.plannedMinutes).toBe(10);
  });

  it("keeps a rounded forty-lesson day at its commitment", () => {
    const result = buildSessionBlocks({
      ...empty,
      dailyMinutes: 240,
      lessons: Array.from({ length: 40 }, (_, i) => lesson(`personal-${i}`, 6)),
    });

    expect(result.blocks).toHaveLength(40);
    expect(result.plannedMinutes).toBe(240);
  });
});

const teaching = (id: string, minutes: number) => ({
  canDo: null,
  estimatedMinutes: minutes,
  kind: "learn" as const,
  lessonId: id,
  payload: toBlockPayload({ returning: "again" }),
});

const newLessons = (blocks: ReturnType<typeof buildSessionBlocks>["blocks"]) =>
  blocks
    .filter(
      (block) => block.kind === "learn" && !block.payload.returning && !block.payload.reinforcement,
    )
    .map((block) => [block.lessonId, block.estimatedMinutes, block.payload.planItemId]);

describe("funding remedial blocks", () => {
  const mistakes = [
    { id: "first", minutes: 0.75, skillId: "s0" },
    { id: "same-skill", minutes: 0.75, skillId: "s0" },
    { id: "other-skill", minutes: 2, skillId: "s1" },
  ];

  it.each([
    { checks: [], minutes: 15 },
    { checks: ["focus-test"], minutes: 16 },
  ])(
    "uses the last due review minute for a mistake and keeps any placement questions ($minutes minutes)",
    ({ checks, minutes }) => {
      const { blocks } = buildSessionBlocks({
        ...baseInput,
        capsules: [capsule("due", 1)],
        dailyMinutes: minutes,
        lessons: [lesson("l1", 14)],
        placementItemIds: checks,
        practice: [],
        remedial: { dated: true, mistakes: mistakes.slice(0, 1), teaching: [] },
      });

      expect(blocks[0]?.payload.mistakeIds).toStrictEqual(["first"]);

      expect(
        blocks
          .filter((block) => block.kind === "review")
          .map(({ payload }) => getBlockItemIds(payload)),
      ).toStrictEqual(checks.length > 0 ? [checks] : []);
    },
  );

  it("leads an exam learner's day with missed questions and keeps dated plan lessons whole", () => {
    const before = buildSessionBlocks(baseInput);

    const after = buildSessionBlocks({
      ...baseInput,
      placementItemIds: ["placement", "recheck"],
      placementRecheckItemIds: ["recheck"],
      remedial: { dated: true, mistakes, teaching: [teaching("old", 5), teaching("other", 3)] },
    });

    expect(after.blocks[0]?.payload.mistakeIds).toStrictEqual([
      "first",
      "other-skill",
      "same-skill",
    ]);

    expect(
      after.blocks.find((block) => block.kind === "review")?.payload.placementItemIds,
    ).toStrictEqual(["placement", "recheck"]);

    expect(
      after.blocks.filter((block) => block.payload.returning).map((block) => block.lessonId),
    ).toStrictEqual(["old"]);

    const datedBefore = buildSessionBlocks({
      ...baseInput,
      placementItemIds: ["placement", "recheck"],
      placementRecheckItemIds: ["recheck"],
    });

    expect(newLessons(after.blocks)).toStrictEqual(newLessons(datedBefore.blocks));
    expect(after.plannedMinutes).toBeLessThanOrEqual(baseInput.dailyMinutes);
    expect(before.blocks.some((block) => block.payload.returning)).toBe(false);
  });

  it("uses the language pattern as teaching after review", () => {
    const pattern = {
      ...teaching("pattern", 3),
      kind: "practice" as const,
      lessonId: null,
      payload: toBlockPayload({ patternId: "019ea8a4-f48a-70e8-98af-d72c80b44280" }),
    };

    const { blocks } = buildSessionBlocks({
      ...baseInput,
      remedial: { dated: false, mistakes: [], teaching: [pattern] },
    });

    expect(blocks[0]?.kind).toBe("review");
    expect(blocks[1]?.payload.patternId).toBe(pattern.payload.patternId);
    expect(blocks[2]?.kind).toBe("learn");
  });

  it("makes a three-minute pattern fit a dated language day with five new lessons", () => {
    const pattern = {
      ...teaching("pattern", 3),
      kind: "practice" as const,
      lessonId: null,
      payload: toBlockPayload({ patternId: "019ea8a4-f48a-70e8-98af-d72c80b44280" }),
    };

    const input = {
      ...baseInput,
      capsules: [],
      dailyMinutes: 25,
      lessons: Array.from({ length: 5 }, (_, index) => lesson(`new-${index}`, 4)),
      placementItemIds: ["placement"],
      practice: [],
    };

    expect(newLessons(buildSessionBlocks(input).blocks)).toHaveLength(5);

    const { blocks, plannedMinutes } = buildSessionBlocks({
      ...input,
      remedial: { dated: true, mistakes: [], teaching: [pattern] },
    });

    expect(blocks.find(({ payload }) => payload.patternId)?.estimatedMinutes).toBe(3);
    expect(newLessons(blocks)).toHaveLength(4);
    expect(plannedMinutes).toBeLessThanOrEqual(25);
  });

  it("lets teaching replace the sole new lesson every other undated study day", () => {
    const input = {
      ...baseInput,
      capsules: [],
      dailyMinutes: 10,
      lessons: [lesson("only-new", 8)],
      practice: [],
    };

    const remedial = { dated: false, mistakes: [], teaching: [teaching("return", 8)] };
    const first = buildSessionBlocks({ ...input, remedial });

    expect(first.blocks.map(({ lessonId }) => lessonId)).toStrictEqual(["return"]);
    expect(first.blocks[0]?.payload.replacedOnlyLesson).toBe(true);

    expect(
      newLessons(
        buildSessionBlocks({
          ...input,
          remedial: { ...remedial, previousReplacedOnlyLesson: true },
        }).blocks,
      ),
    ).toStrictEqual(newLessons(buildSessionBlocks(input).blocks));

    expect(buildSessionBlocks({ ...input, remedial: { ...remedial, dated: true } })).toStrictEqual(
      buildSessionBlocks(input),
    );
  });

  it("uses at most the last ordinary lesson on an undated day", () => {
    const input = {
      ...baseInput,
      capsules: [],
      dailyMinutes: 24,
      lessons: [lesson("first", 8), lesson("last", 8)],
      practice: [],
    };

    const { blocks } = buildSessionBlocks({
      ...input,
      remedial: { dated: false, mistakes: [], teaching: [teaching("return", 8)] },
    });

    expect(blocks.map((block) => block.lessonId)).toStrictEqual(["return", "first"]);

    const dated = buildSessionBlocks({
      ...input,
      remedial: { dated: true, mistakes: [], teaching: [teaching("return", 8)] },
    });

    expect(dated).toStrictEqual(buildSessionBlocks(input));
  });

  it("preserves a healthy day and excludes a lesson too long to fund", () => {
    const baseline = buildSessionBlocks(baseInput);

    expect(
      buildSessionBlocks({
        ...baseInput,
        remedial: { dated: true, mistakes: [], teaching: [teaching("too-long", 40)] },
      }),
    ).toStrictEqual(baseline);

    expect(
      buildSessionBlocks({ ...baseInput, remedial: { dated: true, mistakes: [], teaching: [] } }),
    ).toStrictEqual(baseline);
  });

  it("keeps welcome-back mistakes short and keeps remedial work off a full-mock day", () => {
    const remedial = { dated: true, mistakes, teaching: [teaching("again", 4)] };

    const welcome = buildSessionBlocks({
      ...baseInput,
      freshStart: "welcomeBack",
      placementItemIds: ["placement"],
      remedial,
    });

    expect(welcome.blocks[0]?.kind).toBe("review");
    expect(welcome.blocks[1]?.payload.mistakeIds).toStrictEqual(["first"]);

    const withoutReview = buildSessionBlocks({ ...baseInput, freshStart: "welcomeBack", remedial });

    expect(withoutReview.blocks[0]?.payload.mistakeIds).toStrictEqual([]);
    expect(withoutReview.blocks[1]?.payload.mistakeIds).toStrictEqual(["first"]);

    const mock = { ...baseInput, checkpoints: [{ ...boss, mock: true }], mockReplacesDay: true };

    expect(buildSessionBlocks({ ...mock, remedial })).toStrictEqual(buildSessionBlocks(mock));
  });

  it("uses one block for a returning lesson also picked for boss reinforcement", () => {
    const { blocks } = buildSessionBlocks({
      ...baseInput,
      checkpoints: [{ ...boss, reinforcement: [lesson("return", 3)] }],
      remedial: { dated: true, mistakes: [], teaching: [teaching("return", 3)] },
    });

    expect(blocks.filter((block) => block.lessonId === "return")).toMatchObject([
      { payload: { reinforcement: true, returning: "again" } },
    ]);
  });
});
