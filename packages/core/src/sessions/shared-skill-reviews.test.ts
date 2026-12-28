import { db, eq, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { LIBRARY_BANK } from "../library/items/question-bank";
import {
  getReviewHorizon,
  loadReviewCapsules,
  loadReviewSkills,
} from "./_utils/load-review-capsules";
import { answerStudyQuestion } from "./answer-study-question";
import { toBlockPayload } from "./block-payload";
import { getStudyBlock } from "./get-study-block";
import { startStudyBlock } from "./start-study-block";

const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = new Date("2020-09-28");

async function setup() {
  freezeClock(NOW);

  const [user, shared, remaining] = await Promise.all([
    userFixture(),
    skillFixture(),
    skillFixture(),
  ]);

  const goals = await Promise.all([
    goalFixture({ timezone: "UTC", userId: user.id }),
    goalFixture({ timezone: "UTC", userId: user.id }),
  ]);

  await Promise.all(goals.map((goal) => planFixture({ goalId: goal.id })));

  const [source, other] = await Promise.all(
    goals.map((goal) => studySessionFixture({ goalId: goal.id, userId: user.id })),
  );

  if (!source || !other) {
    throw new Error("Missing sessions");
  }

  const items = await Promise.all(
    [shared, shared, remaining].map((skill) =>
      itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    ),
  );

  const [first, second, third] = items;

  if (!first || !second || !third) {
    throw new Error("Missing questions");
  }

  await Promise.all(
    [shared, remaining].map((skill) =>
      learnerSkillFixture({
        difficulty: 5,
        due: TODAY,
        lastReviewedAt: new Date("2020-09-27T12:00:00Z"),
        reps: 2,
        skillId: skill.id,
        stability: 1,
        state: "learning",
        userId: user.id,
      }),
    ),
  );

  const capsule = {
    format: "rapidFire" as const,
    itemIds: [first.id, second.id],
    key: `skill:${shared.id}`,
    lessonId: null,
    skillIds: [shared.id],
    title: "Shared topic",
  };

  const [sourceBlock, otherBlock] = await Promise.all([
    studySessionBlockFixture({
      kind: "review",
      payload: toBlockPayload({ capsules: [capsule], skillIds: [shared.id] }),
      sessionId: source.id,
      startedAt: NOW,
      status: "active",
    }),
    studySessionBlockFixture({
      kind: "review",
      payload: toBlockPayload({
        capsules: [
          {
            ...capsule,
            itemIds: items.map((item) => item.id),
            skillIds: [shared.id, remaining.id],
          },
        ],
        skillIds: [shared.id, remaining.id],
      }),
      sessionId: other.id,
    }),
  ]);

  mockSession(user.id);

  return {
    first,
    items,
    other,
    otherBlock,
    remaining,
    second,
    shared,
    source,
    sourceBlock,
    third,
    user,
  };
}

async function answerShared(fixture: Awaited<ReturnType<typeof setup>>, correct: boolean) {
  await expect(
    answerStudyQuestion({
      blockId: fixture.sourceBlock.id,
      input: {
        answer: pickInBlock({
          blockId: fixture.sourceBlock.id,
          item: fixture.first,
          right: correct,
        }),
        durationMs: 6000,
        itemId: fixture.first.id,
        timeZone: "UTC",
      },
      sessionId: fixture.source.id,
    }),
  ).resolves.toMatchObject({ feedback: { isCorrect: correct }, status: "ready" });
}

describe("shared daily skill reviews", () => {
  it("puts what was reviewed today last, even if its due date stayed today", async () => {
    const fixture = await setup();
    await answerShared(fixture, false);

    await db
      .update(tables.learnerSkills)
      .set({ due: TODAY })
      .where(matching.learnerSkills({ skillId: fixture.shared.id, userId: fixture.user.id }));

    await expect(
      loadReviewSkills({
        horizon: getReviewHorizon({ localDate: TODAY, timeZone: "UTC" }),
        skillIds: [fixture.shared.id, fixture.remaining.id],
        userId: fixture.user.id,
      }),
    ).resolves.toStrictEqual([
      { due: true, skillId: fixture.remaining.id },
      { due: false, skillId: fixture.shared.id },
    ]);
  });

  it("uses quick questions before wordy matches and keeps a skill with only a wordy match", async () => {
    const { remaining, shared, third, user } = await setup();

    const content = {
      pairs: [
        { left: "Mars", right: "A planet with a surface rich in iron oxide" },
        { left: "Moon", right: "Earth's only natural satellite" },
      ],
      question: "Match each object with its description.",
      reason: "The Moon orbits Earth.",
    };

    await Promise.all([
      itemFixture({ content, format: "matchPairs", skillId: shared.id }),
      db
        .update(tables.items)
        .set({ content, format: "matchPairs" })
        .where(eq(tables.items.id, third.id)),
    ]);

    const capsules = await loadReviewCapsules({
      bank: LIBRARY_BANK,
      cap: 10,
      examBlueprintId: null,
      field: null,
      horizon: getReviewHorizon({ localDate: TODAY, timeZone: "UTC" }),
      netScoring: false,
      picks: [1],
      planLessons: [],
      reviewed: [shared.id, remaining.id],
      skillIds: [shared.id, remaining.id],
      userId: user.id,
    });

    expect(capsules).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ format: "rapidFire", skillIds: [shared.id] }),
        expect.objectContaining({
          format: "matchPairs",
          itemIds: [third.id],
          skillIds: [remaining.id],
        }),
      ]),
    );
  });

  it("keeps a started Review whole when another goal reviews one of its skills", async () => {
    const fixture = await setup();

    await startStudyBlock({
      blockId: fixture.otherBlock.id,
      input: {},
      sessionId: fixture.other.id,
    });

    await answerStudyQuestion({
      blockId: fixture.otherBlock.id,
      input: {
        answer: pickInBlock({ blockId: fixture.otherBlock.id, item: fixture.first }),
        durationMs: 6000,
        itemId: fixture.first.id,
      },
      sessionId: fixture.other.id,
    });

    await answerShared(fixture, true);

    const detail = await getStudyBlock({
      blockId: fixture.otherBlock.id,
      sessionId: fixture.other.id,
    });

    expect(
      detail.status === "ready" && detail.detail.questions.map((question) => question.itemId),
    ).toStrictEqual(fixture.items.map((item) => item.id));

    expect(detail.status === "ready" && detail.detail.questions[0]?.answered).toMatchObject({
      isCorrect: true,
    });
  });
});
