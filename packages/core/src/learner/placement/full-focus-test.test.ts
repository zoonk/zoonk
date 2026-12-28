import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { pickPlacementItemSkills } from "../../lookahead/placement-item-skills";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { PLAN_SHOWN, examTestGoalFixture } from "../_test-utils/exam-test-goal";
import { lowGuessTapItems } from "../_test-utils/placement-tap-items";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { getGoalPlacement } from "./get-goal-placement";
import { startPlacementSitting } from "./start-placement-sitting";

const DONT_KNOW = { dontKnow: true } as const;

/** Two subjects of four topics each, where each topic builds on the one before it. */
async function fullTestGoal({ written = true } = {}) {
  const fixture = await examTestGoalFixture({
    goal: PLAN_SHOWN,
    subjects: [
      { name: "Direito", questions: 40, skills: 4 },
      { name: "Português", questions: 30, skills: 4 },
    ],
  });

  const { goal, plan, skills, subjectOf } = fixture;

  await Promise.all(
    skills.flatMap((skill, index) => {
      const basic = skills[index - 1];

      return basic?.area === skill.area
        ? [skillPrerequisiteFixture({ prerequisiteId: basic.id, skillId: skill.id })]
        : [];
    }),
  );

  const bank = written
    ? (await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)))).flat()
    : [];

  const answers = new Map(bank.map(({ answer, item }) => [item.id, answer]));

  const start = async () => {
    const result = await startPlacementSitting({
      goalId: goal.id,
      input: { length: "wholeCourse" },
    });

    if (result.status !== "ready") {
      throw new Error(`The full test didn't start: ${result.status}`);
    }

    return result.placement;
  };

  /** Answers to the end: right on the topics of `knows`, "I don't know yet" on the rest. */
  const answerAll = async (knows: (subject: string | null) => boolean) => {
    let placement = await start();

    while (placement.next) {
      const { itemId, skillId } = placement.next;
      const right = answers.get(itemId);

      if (!right) {
        throw new Error("The full test asked a question a guess could pass");
      }

      // oxlint-disable-next-line no-await-in-loop -- Each answer decides the next question.
      const result = await answerPlacementQuestion({
        goalId: goal.id,
        input: {
          answer: knows(subjectOf(skillId)) ? right : DONT_KNOW,
          durationMs: 10_000,
          itemId,
        },
      });

      if (result.status !== "ready") {
        throw new Error(`The answer wasn't taken: ${result.status}`);
      }

      ({ placement } = result);
    }

    return placement;
  };

  const skippedAreas = async () => {
    const where = { planId: plan.id, status: "testedOut" } satisfies Filter<"planItems">;
    const items = await db.query.planItems.findMany({ columns: { skillId: true }, where });
    return items.map((item) => subjectOf(item.skillId ?? undefined));
  };

  /** The topic asked once questions on `skillId` land. */
  const askedAfterWriting = async (skillId: string) => {
    await lowGuessTapItems(skillId);
    const read = await getGoalPlacement({ goalId: goal.id });
    return read.status === "ready" ? read.placement.next?.skillId : null;
  };

  return { ...fixture, answerAll, askedAfterWriting, bank, skippedAreas, start };
}

describe("an exam goal's full Focus test", () => {
  it("is offered beside the quick test, and alone once the quick one has an answer", async () => {
    const { goal } = await fullTestGoal();

    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: {
        focusTest: {
          offer: { questions: 6 },
          offers: [
            { length: "quick", minutes: 3, questions: 6 },
            { length: "wholeCourse", minutes: 9, questions: 16 },
          ],
        },
      },
    });

    const quick = await startPlacementSitting({ goalId: goal.id, input: {} });
    const itemId = (quick.status === "ready" && quick.placement.next?.itemId) || "";

    await answerPlacementQuestion({
      goalId: goal.id,
      input: { answer: DONT_KNOW, durationMs: 10_000, itemId },
    });

    await expect(finishGoalPlacement({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      completion: { focusTest: { offers: [{ length: "wholeCourse" }] } },
    });
  });

  it("is offered beside the quick test on a goal placed before the test kept its own state", async () => {
    const { goal, items, user } = await fullTestGoal();
    const [item] = items;

    await attemptFixture({
      isCorrect: true,
      isPlacement: true,
      itemId: item!.id,
      skillId: item!.skillId,
      userId: user.id,
    });

    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: {
        focusTest: { checkpoint: null, offers: [{ length: "quick" }, { length: "wholeCourse" }] },
      },
    });
  });

  it("skips what the learner knows with the basics under it, once, and Undo brings it back", async () => {
    const { answerAll, goal, skippedAreas } = await fullTestGoal();
    const last = await answerAll((subject) => subject === "Direito");

    // Direito's last topic twice, then the three under it; Português ends at three misses.
    expect(last).toMatchObject({ answered: 8, status: "done" });

    const finished = await finishGoalPlacement({ goalId: goal.id, input: {} });

    expect(finished).toMatchObject({
      completion: {
        finish: { lessonsSkipped: 4 },
        focusTest: { checkpoint: { focus: { rows: [{ subject: { name: "Português" } }] } } },
        lessonsSkipped: 4,
      },
    });

    await expect(skippedAreas()).resolves.toStrictEqual(Array.from({ length: 4 }, () => "Direito"));

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    const path = await getGoalPath(goal.id);

    const skips =
      path.status === "ready"
        ? path.plan.changes.filter((change) => change.kind === "testedOut")
        : [];

    expect(skips).toMatchObject([{ canUndo: true, lessonsKnown: 4 }]);

    await decidePathChange({
      changeId: skips[0]!.id,
      decision: { status: "undone" },
      goalId: goal.id,
    });

    await expect(skippedAreas()).resolves.toStrictEqual([]);
  });

  it("takes the answer to a question that others written meanwhile have put second", async () => {
    const { askedAfterWriting, goal, skills, start } = await fullTestGoal({ written: false });
    await start();

    const [tap] = await lowGuessTapItems(skills[7]!.id);
    const shown = await getGoalPlacement({ goalId: goal.id });

    expect(shown).toMatchObject({ placement: { next: { skillId: skills[7]!.id } } });

    await expect(askedAfterWriting(skills[3]!.id)).resolves.toBe(skills[3]!.id);

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: tap!.answer, durationMs: 10_000, itemId: tap!.item.id },
      }),
    ).resolves.toMatchObject({ isCorrect: true, status: "ready" });
  });

  it("refuses a question answered in an earlier test, which would prove nothing new", async () => {
    const { bank, goal, skills, start, user } = await fullTestGoal();
    const old = bank.find(({ item }) => item.skillId === skills[3]!.id);

    await attemptFixture({
      isCorrect: true,
      itemId: old!.item.id,
      skillId: old!.item.skillId,
      userId: user.id,
    });

    await start();

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: old!.answer, durationMs: 10_000, itemId: old!.item.id },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });
  });

  it("has new questions written on a topic whose stored ones the learner already answered", async () => {
    const { bank, goal, skills, start, user } = await fullTestGoal();
    const skillId = skills[3]!.id;

    await Promise.all(
      bank
        .filter(({ item }) => item.skillId === skillId)
        .map(({ item }) =>
          attemptFixture({ isCorrect: true, itemId: item.id, skillId, userId: user.id }),
        ),
    );

    await start();

    const { skills: picked } = await pickPlacementItemSkills({
      forPlacement: true,
      goalId: goal.id,
      skillIds: [skillId],
    });

    expect(picked).toMatchObject([{ id: skillId, tapsNeeded: 3 }]);
  });

  it("has its missing questions written when it starts, and waits for the first", async () => {
    const { askedAfterWriting, goal, plan, skills, start, user } = await fullTestGoal({
      written: false,
    });

    await expect(start()).resolves.toMatchObject({ next: null, status: "waitingForQuestions" });

    const owed = await listOwed(user.id);
    const input = owed.find((entry) => entry.kind === "preparePlacementItems")?.input;

    expect(input).toMatchObject({ goalId: goal.id, skillIds: expect.any(Array) });

    await expect(askedAfterWriting(skills[3]!.id)).resolves.toBe(skills[3]!.id);

    await db
      .update(tables.plans)
      .set({ placementPreparedAt: new Date() })
      .where(eq(tables.plans.id, plan.id));

    await db.delete(tables.items).where(matching.items({ skillId: skills[3]!.id }));

    // Nothing came of the writing, so the test ends instead of waiting on it.
    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: { next: null, status: "done" },
    });
  });
});
