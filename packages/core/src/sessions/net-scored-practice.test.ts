import { found, prisma } from "@zoonk/db";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { blockPracticeFixture } from "./_test-utils/block-questions";
import {
  NET_SCORED_EXAM_STRUCTURE,
  SESSION_NOW,
  daysAgo,
  sessionGoalFixture,
  statementContent,
} from "./_test-utils/session-goal";
import { addAreaPracticeBlock } from "./add-area-practice-block";
import { answerStudyQuestion } from "./answer-study-question";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";
import { startStudyBlock } from "./start-study-block";

async function netScoredPracticeDay() {
  const [user, blueprint] = await Promise.all([
    userFixture(),
    examBlueprintFixture({ structure: NET_SCORED_EXAM_STRUCTURE }),
  ]);

  const { goal, planItems, skills } = await sessionGoalFixture({
    fightsDone: true,
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
    itemsPerSkill: 0,
    lessons: 1,
    userId: user.id,
  });

  const skillId = skills[0]?.id ?? "";

  const [blank, wrong] = await Promise.all(
    [false, false].map((isTrue) =>
      itemFixture({ content: statementContent(isTrue), format: "trueFalse", skillId }),
    ),
  );

  assert(planItems[0]);

  await found(
    prisma.orm.public.PlanItem.where({ id: planItems[0].id }).updateAll({ status: "done" }),
  );

  await learnerSkillFixture({
    due: new Date("2026-10-05T00:00:00Z"),
    lastReviewedAt: daysAgo(3),
    reps: 2,
    skillId,
    userId: user.id,
  });

  mockSession(user.id);
  return { goal, ids: { blank: blank?.id, wrong: wrong?.id } };
}

describe("net-scored practice", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets a Cebraspe goal's practice leave statements blank and scores it net", async () => {
    const { goal, ids } = await netScoredPracticeDay();
    const practice = await blockPracticeFixture(goal.id);
    const ref = { blockId: practice.id, sessionId: practice.sessionId };

    await startStudyBlock({ ...ref, input: {} });
    const detail = await getStudyBlock(ref);
    const questions = detail.status === "ready" ? detail.detail.questions : [];

    expect(detail).toMatchObject({ detail: { block: { netScored: true } } });

    expect(new Set(questions.map((question) => question.itemId))).toStrictEqual(
      new Set([ids.blank, ids.wrong]),
    );

    const feedback = await questions.reduce<Promise<Record<string, unknown>>>(
      async (previous, question) => {
        const answered = await previous;

        const result = await answerStudyQuestion({
          ...ref,
          input: {
            answer: question.itemId === ids.blank ? { dontKnow: true } : { isTrue: true },
            durationMs: 2000,
            itemId: question.itemId,
          },
        });

        return { ...answered, [question.itemId]: result };
      },
      Promise.resolve({}),
    );

    expect(feedback[ids.blank ?? ""]).toMatchObject({
      feedback: { blank: true, isCorrect: false, savedToNotebook: false },
      status: "ready",
    });

    expect(feedback[ids.wrong ?? ""]).toMatchObject({
      feedback: { blank: false, isCorrect: false, savedToNotebook: true },
      status: "ready",
    });

    const reopened = await getStudyBlock(ref);
    const answered = reopened.status === "ready" ? reopened.detail.questions : [];

    expect(answered.find((question) => question.itemId === ids.blank)?.answered).toStrictEqual({
      blank: true,
      isCorrect: false,
    });

    expect(answered.find((question) => question.itemId === ids.wrong)?.answered).toStrictEqual({
      blank: false,
      isCorrect: false,
    });

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
      completion: { correct: 0, netScore: -1, total: 2 },
      status: "ready",
    });
  });

  it("scores an area's extra practice like the goal's exam", async () => {
    const user = await userFixture();

    const { chapters, goal, skills } = await learnerGoalFixture({
      fightsDone: true,
      rounds: [2, 2],
      userId: user.id,
    });

    await Promise.all(
      skills.map((skill) =>
        learnerSkillFixture({
          difficulty: 5,
          lastReviewedAt: daysAgo(3),
          reps: 2,
          skillId: skill.id,
          stability: 2,
          state: "learning",
          userId: user.id,
        }),
      ),
    );

    mockSession(user.id);

    const practiceArea = (areaId: string | undefined) =>
      addAreaPracticeBlock({ goalId: goal.id, input: { areaId: areaId ?? "", timeZone: "UTC" } });

    await expect(practiceArea(chapters[0]?.id)).resolves.toMatchObject({
      block: { kind: "practice", netScored: false },
      status: "ready",
    });

    const blueprint = await examBlueprintFixture({ structure: NET_SCORED_EXAM_STRUCTURE });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        examBlueprintId: blueprint.id,
        kind: "exam",
      }),
    );

    await expect(practiceArea(chapters[1]?.id)).resolves.toMatchObject({
      block: { kind: "practice", netScored: true },
      status: "ready",
    });
  });
});
