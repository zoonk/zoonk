import { db, eq, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { listeningGoalFixture } from "@zoonk/testing/fixtures/listening";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { askPlacement } from "../_test-utils/exam-test-goal";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { getGoalPlacement } from "./get-goal-placement";

const MAX_QUESTIONS = 8;

async function setup() {
  const fixture = await listeningGoalFixture();
  const { blueprint, listeningSkills, reading, user } = fixture;

  const [onReading, ...onListening] = await Promise.all(
    [reading, ...listeningSkills].map((skill) =>
      itemFixture({
        content: choiceItemContent(),
        examBlueprintId: blueprint.id,
        skillId: skill.id,
      }),
    ),
  );

  mockSession(user.id);
  return { ...fixture, onListening, onReading };
}

async function answerEveryQuestion({
  asked = [],
  goalId,
}: {
  asked?: string[];
  goalId: string;
}): Promise<{ asked: string[] }> {
  const placement = await askPlacement(goalId);
  const next = placement?.next;

  if (!next || asked.length >= MAX_QUESTIONS) {
    return { asked };
  }

  await answerPlacementQuestion({
    goalId,
    input: {
      answer: await pickInPlacement({ itemId: next.itemId }),
      durationMs: 5000,
      itemId: next.itemId,
    },
  });

  return answerEveryQuestion({ asked: [...asked, next.skillId], goalId });
}

describe("placement on an exam whose listening is practiced only with recordings", () => {
  it("never asks a listening skill or has questions written for it", async () => {
    const { goal, listeningSkills, reading, user } = await setup();
    const listening = new Set(listeningSkills.map((skill) => skill.id));

    await db
      .update(tables.plans)
      .set({ placementPreparedAt: new Date() })
      .where(eq(tables.plans.goalId, goal.id));

    const { asked } = await answerEveryQuestion({ goalId: goal.id });

    expect(asked).toStrictEqual([reading.id]);

    await expect(listOwed(user.id)).resolves.toContainEqual(
      expect.objectContaining({
        input: expect.objectContaining({ skillIds: [reading.id] }),
        kind: "preparePlacementItems",
      }),
    );

    const placement = await getGoalPlacement({ goalId: goal.id });

    expect(
      placement.status === "ready" &&
        placement.placement.needsItems.some((id) => listening.has(id)),
    ).toBe(false);
  });

  it("asks nothing before its exam's blueprint is linked, so a listening skill never gets a text question", async () => {
    const { blueprint, goal, listeningSkills, reading } = await setup();
    const listening = new Set(listeningSkills.map((skill) => skill.id));

    await Promise.all([
      db.update(tables.goals).set({ examBlueprintId: null }).where(eq(tables.goals.id, goal.id)),
      ...[reading, ...listeningSkills].map((skill) =>
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
      ),
    ]);

    const waiting = await getGoalPlacement({ goalId: goal.id });

    expect(waiting.status === "ready" && waiting.placement).toMatchObject({
      next: null,
      status: "preparing",
    });

    await db
      .update(tables.goals)
      .set({ examBlueprintId: blueprint.id })
      .where(eq(tables.goals.id, goal.id));

    await db
      .update(tables.plans)
      .set({ placementPreparedAt: new Date() })
      .where(eq(tables.plans.goalId, goal.id));

    const { asked } = await answerEveryQuestion({ goalId: goal.id });

    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((id) => listening.has(id))).toStrictEqual([]);
  });

  it("never skips a listening skill's lessons on a right answer to a text question about it", async () => {
    const { goal, listeningSkills, onListening, user } = await setup();
    const [heard] = onListening;

    await attemptFixture({
      isCorrect: true,
      itemId: heard?.id ?? null,
      skillId: heard?.skillId ?? null,
      userId: user.id,
    });

    const result = await finishGoalPlacement({ goalId: goal.id, input: {} });
    const known = result.status === "ready" ? result.completion.knownSkillIds : [];

    expect(known.filter((id) => listeningSkills.some((skill) => skill.id === id))).toStrictEqual(
      [],
    );
  });
});
