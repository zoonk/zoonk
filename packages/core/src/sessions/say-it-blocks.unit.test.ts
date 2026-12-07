import { describe, expect, it } from "vitest";
import { type SayItCandidate, placeSayIts } from "./_utils/say-it-blocks";
import {
  type BlockCapsule,
  getBlockItemIds,
  readBlockPayload,
  readSayItLesson,
  toBlockPayload,
} from "./block-payload";
import { type PlannedBlock, type SessionBuildInput, buildSessionBlocks } from "./session-builder";

function sayItLesson(stepId: string) {
  return readSayItLesson({
    lesson: {
      language: "pt",
      lessonId: "lesson",
      level: "beginner",
      step: { content: { targetText: "Hi" }, id: stepId, kind: "spokenAnswer", listening: {} },
      targetLanguage: "en",
    },
    replacesItemIds: ["unused"],
    skillId: "unused",
    source: "due",
  });
}

function candidate(
  stepId: string,
  { mistakeIds = [], skillId = "s0" }: { mistakeIds?: string[]; skillId?: string } = {},
): SayItCandidate {
  return { lesson: sayItLesson(stepId), mistakeIds, skillId, source: "missed" };
}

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

function block(kind: PlannedBlock["kind"], payload: Parameters<typeof toBlockPayload>[0]) {
  return {
    canDo: null,
    estimatedMinutes: 6,
    kind,
    lessonId: null,
    payload: toBlockPayload(payload),
  };
}

const practiceIds = ["p0", "p1", "p2", "p3"];
const practiceItems = practiceIds.map((itemId) => ({ itemId, skillId: "s0" }));

function sayItOf(blocks: readonly PlannedBlock[]) {
  return blocks.map(({ payload }) =>
    payload.sayIt
      ? {
          replacesItemIds: payload.sayIt.replacesItemIds,
          skillId: payload.sayIt.skillId,
          stepId: readSayItLesson(payload.sayIt).step.id,
        }
      : null,
  );
}

describe(placeSayIts, () => {
  it("puts one say-it in the review, on a capsule's skill, and the next in practice, in place of its last questions", () => {
    const blocks = [
      block("review", { capsules: [capsule("a"), capsule("b")] }),
      block("practice", { itemIds: practiceIds }),
    ];

    const placed = placeSayIts({
      blocks,
      practice: practiceItems,
      work: {
        candidates: [
          candidate("first"),
          candidate("second", { skillId: "b-skill" }),
          candidate("third"),
        ],
        practice: true,
        review: true,
      },
    });

    expect(sayItOf(placed)).toStrictEqual([
      { replacesItemIds: capsule("b").itemIds, skillId: "b-skill", stepId: "second" },
      { replacesItemIds: ["p2", "p3"], skillId: "s0", stepId: "first" },
    ]);

    expect(placed.map(({ payload }) => getBlockItemIds(payload))).toStrictEqual(
      blocks.map(({ payload }) => getBlockItemIds(payload)),
    );
  });

  it("leaves blocks as they are where the day has no room left or a block can't fit it", () => {
    const work = {
      candidates: [candidate("one", { skillId: "a-skill" })],
      practice: false,
      review: true,
    };

    const blocks = [
      block("review", { capsules: [capsule("a", 2), capsule("b")] }),
      block("practice", { itemIds: practiceIds }),
      block("practice", { itemIds: ["only", "two"] }),
    ];

    expect(sayItOf(placeSayIts({ blocks, practice: practiceItems, work }))).toStrictEqual([
      null,
      null,
      null,
    ]);

    const recording = [{ itemId: "p3", setId: "set", skillId: "s0" }];
    const practiceOnly = { ...work, practice: true, review: false };

    expect(
      sayItOf(placeSayIts({ blocks: [blocks[1]!], practice: recording, work: practiceOnly })),
    ).toStrictEqual([null]);
  });

  it("doesn't ask a sentence the day's mistake practice already asks", () => {
    const placed = placeSayIts({
      blocks: [
        block("practice", { mistakeIds: ["missed"] }),
        block("practice", { itemIds: practiceIds }),
      ],
      practice: practiceItems,
      work: {
        candidates: [candidate("asked", { mistakeIds: ["missed"] }), candidate("fresh")],
        practice: true,
        review: true,
      },
    });

    expect(sayItOf(placed)).toStrictEqual([
      null,
      { replacesItemIds: ["p2", "p3"], skillId: "s0", stepId: "fresh" },
    ]);
  });
});

describe("a say-it in the day's build", () => {
  const input: SessionBuildInput = {
    capsules: [capsule("a"), capsule("b")],
    checkpoints: [],
    dailyMinutes: 30,
    freshStart: null,
    lessons: [],
    netScored: false,
    placementItemIds: [],
    practice: Array.from({ length: 12 }, (_, index) => ({ itemId: `p${index}`, skillId: "s0" })),
    practiceShare: 0.3,
    produces: [],
    reviewPlanItemId: null,
    topics: new Map([["s0", { area: "Language", name: "Greetings" }]]),
  };

  it("swaps questions out without changing a block's minutes", () => {
    const without = buildSessionBlocks(input).blocks;

    const withSayIts = buildSessionBlocks({
      ...input,
      sayIt: {
        candidates: [candidate("review", { skillId: "a-skill" }), candidate("practice")],
        practice: true,
        review: true,
      },
    }).blocks;

    expect(
      withSayIts.map(({ estimatedMinutes, kind }) => ({ estimatedMinutes, kind })),
    ).toStrictEqual(without.map(({ estimatedMinutes, kind }) => ({ estimatedMinutes, kind })));

    expect(withSayIts.filter(({ payload }) => payload.sayIt).map(({ kind }) => kind)).toStrictEqual(
      ["review", "practice"],
    );
  });

  it("reads a block saved before say-its existed", () => {
    const payload = readBlockPayload({ payload: { itemIds: ["a"] } });

    expect(payload.itemIds).toStrictEqual(["a"]);
    expect(payload.sayIt).toBeUndefined();
  });
});
