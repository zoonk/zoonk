import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockSession } from "../../_test-utils/mock-session";
import { analytics } from "../../_test-utils/test-boundaries";
import {
  UNIT_PLAN_SELECT,
  loadCertificateUnits,
} from "../../certificates/_utils/load-certificate-units";
import { decidePlanChange } from "../../plans/decide-plan-change";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { lowGuessTapItems } from "../_test-utils/placement-tap-items";
import { loadClaimEvents } from "../_utils/load-skill-claims";
import { listKnownSkills, readSkillClaims } from "../_utils/skill-claims";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { getGoalPlacement } from "./get-goal-placement";
import { startPlacementSitting } from "./start-placement-sitting";

/** The course start's "Test Started" properties for a learner whose plan isn't shown yet. */
async function startEvent(placementRequested: boolean): Promise<unknown> {
  const user = await userFixture();

  const { goal, skills } = await learnerGoalFixture({
    itemsPerSkill: 0,
    phases: [8],
    userId: user.id,
  });

  await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

  await prisma.goal.update({
    data: { details: { placementRequested }, planRevealedAt: null },
    where: { id: goal.id },
  });

  mockSession(user.id);
  analytics.trackServerEvent.mockClear();
  const flush = runDeferredWork();
  await startPlacementSitting({ goalId: goal.id, input: { length: "wholeCourse" } });
  await flush();

  return analytics.trackServerEvent.mock.calls.flat().find((event) => event.name === "Test Started")
    ?.properties;
}

describe("course placement contracts", () => {
  it("serves released Android's read-only onboarding and explicit Plan starts through completion and Undo", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [8],
      userId: user.id,
    });

    const banks = await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));
    const items = banks.flat();
    mockSession(user.id);
    const goalId = goal.id;

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { attempt: null, next: null, status: "unavailable" },
    });

    const opened = await startPlacementSitting({ goalId, input: { length: "wholeCourse" } });

    if (opened.status !== "ready" || !opened.placement.attempt) {
      throw new Error("Expected a course start");
    }

    const { id } = opened.placement.attempt;

    expect(opened.placement.attempt).toMatchObject({
      estimatedMinutes: 4,
      length: "quick",
      part: 1,
      partComplete: false,
      questions: 8,
    });

    let placement = opened.placement;

    while (placement.next) {
      const itemId = placement.next.itemId;
      const tap = items.find(({ item }) => item.id === itemId);

      if (!tap) {
        throw new Error("Expected a banked item");
      }

      const request = {
        goalId,
        input: {
          answer: tap.answer,
          attemptId: id,
          durationMs: 1000,
          itemId: tap.item.id,
          part: 1,
        },
      };

      // oxlint-disable-next-line no-await-in-loop -- The server chooses the next question.
      const saved = await answerPlacementQuestion(request);

      if (saved.status !== "ready") {
        throw new Error("Expected the frozen question to be answered");
      }

      expect(saved.placement.answered).toBe(placement.answered + 1);

      // oxlint-disable-next-line no-await-in-loop -- Replay each answer before taking the next.
      await expect(answerPlacementQuestion(request)).resolves.toMatchObject({
        placement: { answered: saved.placement.answered },
        status: "ready",
      });

      placement = saved.placement;

      expect(placement.answered).toBeLessThanOrEqual(8);
    }

    expect(placement).toMatchObject({ attempt: { id }, result: null, status: "done" });

    const result = await finishGoalPlacement({ goalId, input: { attemptId: id, part: 1 } });

    if (result.status !== "ready" || !result.completion.result) {
      throw new Error("Expected a result");
    }

    expect(result.completion.changeId).toBeTruthy();

    const skipped = result.completion.lessonsSkipped;

    expect(skipped).toBeGreaterThan(0);

    expect(result.completion.result).toMatchObject({
      course: { chapters: [{ lessons: 8, skipped, start: true }], lessons: 8 },
      lessonsSkipped: skipped,
      nextLesson: { estimatedMinutes: expect.any(Number), title: expect.any(String) },
    });

    const events = await loadClaimEvents({
      goalId,
      skillIds: skills.map((skill) => skill.id),
      userId: user.id,
    });

    expect(events.filter((event) => event.kind === "passedOver")).toHaveLength(skipped);
    expect(events.filter((event) => event.kind === "claim")).toHaveLength(0);
    expect(listKnownSkills({ events }).size).toBe(0);

    expect([...readSkillClaims(events).values()]).toStrictEqual(
      Array.from({ length: skipped }, () => "toConfirm"),
    );

    const plan = await prisma.plan.findUniqueOrThrow({
      select: UNIT_PLAN_SELECT,
      where: { goalId },
    });

    const allElseFinished = {
      ...plan,
      items: plan.items.map((item) =>
        item.status === "testedOut"
          ? item
          : { ...item, completedAt: new Date(), status: "done" as const },
      ),
    };

    const cert = await loadCertificateUnits({ goal, plan: allElseFinished });

    expect(cert.units.length).toBeGreaterThan(0);
    expect(cert.units.every((unit) => !unit.finished)).toBe(true);

    const undo = await decidePlanChange({
      changeId: result.completion.changeId!,
      goalId,
      input: { status: "undone" },
    });

    expect(undo.status).toBe("updated");

    await expect(
      prisma.planItem.count({ where: { plan: { goalId }, status: "testedOut" } }),
    ).resolves.toBe(0);

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: {
        result: {
          changeId: null,
          course: { chapters: [{ skipped: 0, start: true }] },
          lessonsSkipped: 0,
        },
      },
    });

    await expect(prisma.learnerSkill.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("calls a course start direct only when the learner asked for the test before seeing the plan", async () => {
    await expect(startEvent(false)).resolves.toMatchObject({ row: "quick", test: "course" });
    await expect(startEvent(true)).resolves.toMatchObject({ row: "direct", test: "course" });
  });
});
