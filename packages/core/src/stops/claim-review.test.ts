import { type Skill, and, countRows, prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createSetUpGoalPlan } from "../plans/_test-utils/set-up-plan";
import { changeGoalPath } from "../plans/change-goal-plan";
import { getGoalPath } from "../plans/get-goal-plan";
import { dailyReviewFixture } from "../sessions/_test-utils/block-questions";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";

const NOW = new Date("2026-09-30T12:00:00Z");
const ZONE = "UTC";

/**
 * A goal whose learner said they're past English's basics, so the plan passed over its two
 * foundation topics, still to confirm, and teaches only what builds on them.
 */
async function passedOverBasics() {
  freezeClock();
  vi.setSystemTime(NOW);

  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Deeper"],
    skills: [
      { area: "English", lessons: 2, round: 0 },
      { area: "English", lessons: 2, round: 0 },
      { area: "English", builds: 0, lessons: 2, round: 1 },
      { area: "English", builds: 1, lessons: 2, round: 1 },
      { area: "Law", lessons: 4, round: 0 },
    ],
  });

  const [grammar, vocabulary] = library.skills as [Skill, Skill];

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2026-09-30" },
    timezone: ZONE,
    userId: user.id,
  });

  await Promise.all([
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ...[grammar, vocabulary].flatMap((skill) =>
      [0, 1, 2].map(() => itemFixture({ content: choiceItemContent(), skillId: skill.id })),
    ),
  ]);

  mockSession(user.id);
  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  const changed = await changeGoalPath({
    goalId: goal.id,
    input: { operations: [{ areas: ["English"], kind: "setAreaStart", start: "pastBasics" }] },
  });

  expect(changed.status).toBe("applied");

  const onPath = (skill: Skill) =>
    countRows(
      prisma.orm.public.PlanItem.where({
        kind: "lesson",
        planId: plan.id,
        skillId: skill.id,
        status: "todo",
      }),
    );

  await expect(Promise.all([onPath(grammar), onPath(vocabulary)])).resolves.toStrictEqual([0, 0]);

  return { goal, grammar, onPath, vocabulary };
}

async function claimQuestions(goalId: string) {
  const { block, session } = await dailyReviewFixture(goalId);

  const items = await prisma.orm.public.Item.where((row) =>
    row.id.in(getBlockItemIds(readBlockPayload(block))),
  ).all();

  const answer = (skill: Skill, right: boolean) => {
    const item = items.find((row) => row.skillId === skill.id);

    if (!item) {
      throw new Error(`The Review asks nothing on ${skill.name}`);
    }

    return answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item, right }),
        durationMs: 3000,
        itemId: item.id,
        timeZone: ZONE,
      },
      sessionId: session.id,
    });
  };

  return { answer, block };
}

describe("a claim the plan rests on, asked in the day's Review", () => {
  it("is confirmed by a right answer, and a wrong one brings its lessons back onto the path as a plan change", async () => {
    const { goal, grammar, onPath, vocabulary } = await passedOverBasics();
    const { answer } = await claimQuestions(goal.id);

    await expect(answer(grammar, false)).resolves.toMatchObject({ feedback: { isCorrect: false } });

    await expect(answer(vocabulary, true)).resolves.toMatchObject({
      feedback: { isCorrect: true },
    });

    await expect(onPath(grammar)).resolves.toBeGreaterThan(0);
    await expect(onPath(vocabulary)).resolves.toBe(0);

    const path = await getGoalPath(goal.id);
    const changes = path.status === "ready" ? path.plan.changes : [];
    const relearn = changes.find((change) => change.kind === "relearn");

    expect(relearn).toMatchObject({ effect: { topics: [grammar.name] }, source: "system" });
    expect(relearn?.effect?.lessonsAdded).toBeGreaterThan(0);

    // Neither is a claim to ask about any more: one is confirmed, the other is being taught.
    await expect(
      loadSkillsToConfirm({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toStrictEqual([]);
  });

  it("settles once when the same answer arrives twice at once", async () => {
    const { goal, grammar } = await passedOverBasics();
    const { answer, block } = await claimQuestions(goal.id);

    await Promise.all([answer(grammar, false), answer(grammar, false)]);

    await expect(
      countRows(
        prisma.orm.public.Attempt.where({ skillId: grammar.id, studySessionId: block.sessionId }),
      ),
    ).resolves.toBe(1);

    await expect(
      countRows(
        prisma.orm.public.PlanChange.where((row) =>
          and(
            row.kind.eq("relearn"),
            row.plan.some((plan) => plan.goalId.eq(goal.id)),
          ),
        ),
      ),
    ).resolves.toBe(1);
  });
});
