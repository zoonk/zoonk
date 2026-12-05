import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it } from "vitest";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { changeGoalPlan } from "../../plans/change-goal-plan";
import { PLAN_SHOWN, examTestGoalFixture, startSitting } from "../_test-utils/exam-test-goal";
import { lowGuessTapItems } from "../_test-utils/placement-tap-items";
import { loadEvidence, loadSeenPlacementItems } from "./_utils/placement-evidence";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { readFocusTestRecord } from "./focus-test-state";
import { getGoalPlacement } from "./get-goal-placement";

describe("diagnostic progress outside the recent model evidence window", () => {
  it("keeps old test coverage, pace and answered items after 1,000 ordinary answers", async () => {
    const { goal, items, skills, user } = await examTestGoalFixture({
      subjects: [{ items: 6, name: "Math", questions: 10 }],
    });

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
    const at = new Date();

    await Promise.all(
      items
        .slice(0, 5)
        .map((item, index) =>
          attemptFixture({
            answeredAt: new Date(at.getTime() + index),
            durationMs: index === 4 ? 900_000 : 120_000,
            isPlacement: true,
            itemId: item.id,
            skillId: item.skillId,
            userId: user.id,
          }),
        ),
    );

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    const saved = readFocusTestRecord(
      await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
    );

    expect(saved?.summary).toMatchObject({ asked: 1, paceMs: 132_000 });

    await prisma.attempt.createMany({
      data: Array.from({ length: 1000 }, (_, index) => ({
        answer: { selectedIndex: 0 },
        answeredAt: new Date(at.getTime() + index + 10),
        durationMs: 1000,
        fromLesson: false,
        hour: 12,
        isCorrect: true,
        localDate: at,
        skillId: skills[0]!.id,
        studySessionId: session.id,
        userId: user.id,
        weekday: 1,
      })),
    });

    const read = await loadEvidence({ skillIds: skills.map((skill) => skill.id), userId: user.id });

    expect(read.evidence).toHaveLength(1005);
    expect(read.placementAnswers).toHaveLength(5);

    expect(read.testSkills).toMatchObject([
      { answered: 5, paceAnswers: 5, paceDurationMs: 660_000 },
    ]);

    const answered = await loadSeenPlacementItems({
      itemIds: items.map((item) => item.id),
      userId: user.id,
    });

    expect(items.slice(0, 5).every((item) => answered.has(item.id))).toBe(true);
    expect(answered.has(items[5]!.id)).toBe(false);

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    const continued = await startSitting(goal.id);

    expect(continued.complete).toBe(true);
    expect(continued.next).toBeNull();

    const after = readFocusTestRecord(
      await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
    );

    expect(after?.summary).toMatchObject({ asked: 1, paceMs: 132_000, unasked: 0 });
  });
});

describe("a finished Focus test after later study", () => {
  it("keeps its own evidence when a subject is skipped and restored after 1,000 later answers", async () => {
    const { goal, skills, user } = await examTestGoalFixture({
      goal: { ...PLAN_SHOWN, timezone: "UTC" },
      subjects: [{ items: 3, name: "Math", questions: 10 }],
    });

    const taps = await lowGuessTapItems(skills[0]!.id);
    const tapAnswers = new Map(taps.map(({ answer, item }) => [item.id, answer]));
    const started = await startSitting(goal.id);

    const first = await answerPlacementQuestion({
      goalId: goal.id,
      input: {
        answer: await pickInPlacement({ itemId: started.next!.itemId }),
        durationMs: 10_000,
        itemId: started.next!.itemId,
      },
    });

    let placement = first.status === "ready" ? first.placement : null;

    for (let turn = 0; turn < 10 && placement && !placement.complete; turn += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Confirmation can start in a further sitting.
      const asking = placement.next ? placement : await startSitting(goal.id);

      if (!asking.next) {
        break;
      }

      const { itemId } = asking.next;
      // oxlint-disable-next-line no-await-in-loop -- Answer the server-selected question.
      const answer = tapAnswers.get(itemId) ?? (await pickInPlacement({ itemId }));
      // oxlint-disable-next-line no-await-in-loop -- The sitting advances once per answer.
      const next = await answerPlacementQuestion({
        goalId: goal.id,
        input: { answer, durationMs: 10_000, itemId },
      });

      placement = next.status === "ready" ? next.placement : null;
    }

    await finishGoalPlacement({ goalId: goal.id, input: {} });
    const at = new Date(Date.now() + 60_000);
    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await prisma.attempt.createMany({
      data: Array.from({ length: 1000 }, (_, index) => ({
        answer: { selectedIndex: 0 },
        answeredAt: new Date(at.getTime() + index),
        durationMs: 1000,
        fromLesson: false,
        hour: 12,
        isCorrect: true,
        localDate: at,
        skillId: skills[0]!.id,
        studySessionId: session.id,
        userId: user.id,
        weekday: 1,
      })),
    });

    for (const kind of ["skipAreas", "restoreAreas"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- Restore follows the persisted skip.
      await changeGoalPlan({
        goalId: goal.id,
        input: { operations: [{ areas: ["Math"], kind }] },
        trackAnalytics: false,
      });
    }

    const read = await getGoalPlacement({ goalId: goal.id });

    expect(read.status === "ready" && read.placement.complete).toBe(true);
    expect(read.status === "ready" && read.placement.knownSkillIds).toStrictEqual([skills[0]!.id]);

    expect(
      readFocusTestRecord(await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }))?.summary
        ?.complete,
    ).toBe(true);
  });
});
