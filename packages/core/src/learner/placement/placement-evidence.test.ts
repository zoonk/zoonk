import { db, foundRow, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { changeGoalPath } from "../../plans/change-goal-plan";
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
            isPlacement: true,
            itemId: item.id,
            skillId: item.skillId,
            userId: user.id,
          }),
        ),
    );

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    const saved = readFocusTestRecord(
      foundRow(await db.query.goals.findFirst({ where: { id: goal.id } })),
    );

    expect(saved?.summary).toMatchObject({ asked: 1 });

    await db
      .insert(tables.attempts)
      .values(
        Array.from({ length: 1000 }, (_, index) => ({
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
      );

    const read = await loadEvidence({ skillIds: skills.map((skill) => skill.id), userId: user.id });

    expect(read.evidence).toHaveLength(1005);
    expect(read.placementAnswers).toHaveLength(5);

    expect(read.testSkills).toMatchObject([{ answered: 5, dontKnow: 0 }]);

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
      foundRow(await db.query.goals.findFirst({ where: { id: goal.id } })),
    );

    expect(after?.summary).toMatchObject({ asked: 1, unasked: 0 });
  });
});

describe("a finished Focus test after later study", () => {
  it("offers the missing proof after a slip only on a later study day", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-12-11T02:59:00Z"));

    const { goal, items, skills, user } = await examTestGoalFixture({
      goal: { timezone: "America/Sao_Paulo" },
      subjects: [{ items: 8, name: "Law", questions: 10 }],
    });

    const skillId = skills[0]!.id;
    const taps = await lowGuessTapItems(skillId);

    await Promise.all(
      [items[0]!, items[1]!, ...taps.map(({ item }) => item)].map((item, index) =>
        attemptFixture({
          answeredAt: new Date(Date.now() - 10_000 + index),
          isCorrect: index !== 1,
          isPlacement: true,
          itemId: item.id,
          localDate: new Date("2026-12-10"),
          skillId,
          userId: user.id,
        }),
      ),
    );

    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: { complete: true, focusTest: { offer: null }, knownSkillIds: [] },
    });

    vi.setSystemTime(new Date("2026-12-11T03:00:00Z"));
    const started = await startSitting(goal.id);

    expect(started.next?.format).toBe("multipleChoice");

    const itemId = started.next!.itemId;
    const answer = await pickInPlacement({ itemId });

    await expect(
      answerPlacementQuestion({ goalId: goal.id, input: { answer, durationMs: 10_000, itemId } }),
    ).resolves.toMatchObject({
      placement: { complete: true, knownSkillIds: [skillId], next: null },
    });
  });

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

    await db
      .insert(tables.attempts)
      .values(
        Array.from({ length: 1000 }, (_, index) => ({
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
      );

    for (const kind of ["skipAreas", "restoreAreas"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- Restore follows the persisted skip.
      await changeGoalPath({ goalId: goal.id, input: { operations: [{ areas: ["Math"], kind }] } });
    }

    const read = await getGoalPlacement({ goalId: goal.id });

    expect(read.status === "ready" && read.placement.complete).toBe(true);
    expect(read.status === "ready" && read.placement.knownSkillIds).toStrictEqual([skills[0]!.id]);

    expect(
      readFocusTestRecord(foundRow(await db.query.goals.findFirst({ where: { id: goal.id } })))
        ?.summary?.complete,
    ).toBe(true);
  });
});
