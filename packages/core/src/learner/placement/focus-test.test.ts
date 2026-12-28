import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { listOwed } from "../../_test-utils/follow-ups";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { analytics } from "../../_test-utils/test-boundaries";
import { isGoalFocusTestAsking } from "../../lookahead/focus-test-asking";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import {
  PLAN_SHOWN,
  type TestPlacement,
  examTestGoalFixture,
  shortPlanExamGoalFixture,
  startSitting,
} from "../_test-utils/exam-test-goal";
import { lowGuessTapItems } from "../_test-utils/placement-tap-items";
import * as placementWrites from "./_utils/apply-placement";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { readFocusTestRecord } from "./focus-test-state";
import { getGoalPlacement } from "./get-goal-placement";

const DONT_KNOW = { dontKnow: true } as const;
/** The right option, wherever placement shows it. */
const RIGHT = "right" as const;

const THREE_SUBJECTS = [
  { name: "Português", questions: 8 },
  { name: "Direito Administrativo", questions: 12 },
  { name: "Informática", questions: 4 },
];

async function read(goalId: string): Promise<TestPlacement> {
  const result = await getGoalPlacement({ goalId });

  if (result.status !== "ready") {
    throw new Error(`No placement: ${result.status}`);
  }

  return result.placement;
}

async function answer({
  given = RIGHT,
  goalId,
  placement,
}: {
  given?: typeof DONT_KNOW | typeof RIGHT;
  goalId: string;
  placement: TestPlacement;
}): Promise<TestPlacement> {
  const itemId = placement.next?.itemId ?? "";
  const picked = given === RIGHT ? await pickInPlacement({ itemId }) : given;

  const result = await answerPlacementQuestion({
    goalId,
    input: { answer: picked, durationMs: 30_000, itemId },
  });

  if (result.status !== "ready") {
    throw new Error(`The answer wasn't taken: ${result.status}`);
  }

  return result.placement;
}

async function answerTimes({
  given,
  goalId,
  placement,
  times,
}: {
  given?: typeof DONT_KNOW | typeof RIGHT;
  goalId: string;
  placement: TestPlacement;
  times: number;
}): Promise<TestPlacement> {
  let current = placement;

  for (let turn = 0; turn < times; turn += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each answer decides the next question.
    current = await answer({ given, goalId, placement: current });
  }

  return current;
}

async function finish(goalId: string) {
  const result = await finishGoalPlacement({ goalId, input: {} });

  if (result.status !== "ready") {
    throw new Error(`Placement didn't finish: ${result.status}`);
  }

  return result.completion;
}

async function readRecord(goalId: string) {
  return readFocusTestRecord(foundRow(await db.query.goals.findFirst({ where: { id: goalId } })));
}

describe("an exam goal's Focus test", () => {
  it("invites with the count and time its subjects fit, and asks nothing before a start", async () => {
    const { goal } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });

    await expect(read(goal.id)).resolves.toMatchObject({
      focusTest: {
        checkpoint: null,
        offer: { minutes: 3 },
        sitting: null,
        subjects: THREE_SUBJECTS.map(({ name }) => ({
          asked: 0,
          key: name,
          name,
          part: null,
          right: 0,
          shortName: null,
          state: "notAsked",
        })),
        suggestsFocus: true,
      },
      next: null,
      started: false,
      status: "done",
    });

    await expect(readRecord(goal.id)).resolves.toBeNull();
  });

  it("opens one sitting however often it starts, and asks each subject before any twice, the heaviest first", async () => {
    const { goal, subjectOf } = await examTestGoalFixture({
      subjects: THREE_SUBJECTS.map((subject) => ({ ...subject, skills: 2 })),
    });

    const flush = runDeferredWork();
    const first = await startSitting(goal.id);

    expect(first).toMatchObject({
      focusTest: {
        offer: { minutes: 3 },
        sitting: {
          answered: 0,
          hint: null,
          minutes: 3,
          questions: 6,
          subject: { name: "Direito Administrativo" },
        },
      },
      started: false,
      status: "asking",
    });

    const opened = await readRecord(goal.id);

    expect(opened?.sitting).toMatchObject({ kind: "first", questions: 6 });

    const again = await startSitting(goal.id);

    await expect(readRecord(goal.id)).resolves.toMatchObject({
      sitting: { id: opened?.sitting?.id },
      startedAt: opened?.startedAt,
    });

    await flush();
    const sittingId = opened?.sitting?.id;

    expect([first.focusTest?.sitting?.id, again.focusTest?.sitting?.id]).toStrictEqual([
      sittingId,
      sittingId,
    ]);

    expect(
      analytics.trackServerEvent.mock.calls
        .flat()
        .filter((event) => event.name === "Test Started" && event.properties.goal_id === goal.id),
    ).toMatchObject([{ properties: { attempt_id: sittingId, test: "focus" } }]);

    const second = await answer({ goalId: goal.id, placement: first });
    const third = await answer({ goalId: goal.id, placement: second });
    const fourth = await answer({ goalId: goal.id, placement: third });

    expect(
      [first, second, third, fourth].map((placement) => subjectOf(placement.next?.skillId)),
    ).toStrictEqual([
      "Direito Administrativo",
      "Português",
      "Informática",
      "Direito Administrativo",
    ]);

    expect(fourth).toMatchObject({
      focusTest: {
        offer: null,
        sitting: { answered: 3, minutes: 2, questions: 6 },
        subjects: [{ asked: 1 }, { asked: 1 }, { asked: 1 }],
      },
      started: true,
      status: "asking",
    });
  });

  it("asks an unanswered subject even when another subject settles its starting point", async () => {
    const { goal, skills, subjectOf } = await examTestGoalFixture({
      subjects: [
        { name: "Math", questions: 10 },
        { name: "Physics", questions: 5 },
      ],
    });

    await skillPrerequisiteFixture({ prerequisiteId: skills[0]!.id, skillId: skills[1]!.id });

    const first = await startSitting(goal.id);

    expect(subjectOf(first.next?.skillId)).toBe("Math");

    const second = await answer({ given: DONT_KNOW, goalId: goal.id, placement: first });

    expect(subjectOf(second.next?.skillId)).toBe("Physics");

    expect(second).toMatchObject({
      areas: [{ confident: true }, { confident: true }],
      status: "asking",
    });

    const last = await answer({ given: DONT_KNOW, goalId: goal.id, placement: second });

    expect(last).toMatchObject({
      focusTest: { subjects: [{ asked: 1 }, { asked: 1 }] },
      next: null,
      status: "done",
    });
  });

  it("replays a lost reply and racing retries, then counts the same choice on the next question", async () => {
    const { goal, user } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });
    const first = await startSitting(goal.id);
    const flush = runDeferredWork();
    const attemptId = first.focusTest!.sitting!.id;

    const send = (itemId: string) =>
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: DONT_KNOW, attemptId, durationMs: 30_000, itemId },
      });

    const itemId = first.next!.itemId;
    const [lost, raced] = await Promise.all([send(itemId), send(itemId)]);
    const repeated = await send(itemId);

    expect(repeated).toMatchObject({
      isCorrect: false,
      placement: { focusTest: { sitting: { answered: 1 } } },
      status: "ready",
    });

    expect([lost, raced]).toStrictEqual([repeated, repeated]);

    if (repeated.status !== "ready") {
      throw new Error("Missing replay");
    }

    const next = repeated.placement.next!.itemId;

    expect(next).not.toBe(itemId);

    await expect(send(next)).resolves.toMatchObject({
      placement: { focusTest: { sitting: { answered: 2 } } },
    });

    await flush();

    expect(
      analytics.trackServerEvent.mock.calls
        .flat()
        .filter((event) => event.name === "Test Answered" && event.properties.goal_id === goal.id),
    ).toMatchObject([
      { properties: { question_number: 1 } },
      { properties: { question_number: 2 } },
    ]);

    await expect(db.query.attempts.findMany({ where: { userId: user.id } })).resolves.toMatchObject(
      [{ focusTestId: attemptId }, { focusTestId: attemptId }],
    );
  });

  it("rejects an unasked item even from a released client without a sitting ID", async () => {
    const { goal, items, user } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });
    const first = await startSitting(goal.id);
    const itemId = items.find((item) => item.id !== first.next?.itemId)!.id;

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: DONT_KNOW, durationMs: 5000, itemId },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);
  });

  it("keeps a newer sitting open when the old screen answers the same item or stops", async () => {
    const { goal, user } = await examTestGoalFixture({
      goal: PLAN_SHOWN,
      subjects: [{ name: "Biologia", questions: 10, skills: 4 }],
    });

    const first = await startSitting(goal.id);
    const attemptId = first.focusTest!.sitting!.id;
    const stop = () => finishGoalPlacement({ goalId: goal.id, input: { attemptId } });

    await expect(stop()).resolves.toMatchObject({ status: "ready" });

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: DONT_KNOW, durationMs: 5000, itemId: first.next!.itemId },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });

    const second = await startSitting(goal.id);

    expect(second.next?.itemId).toBe(first.next!.itemId);

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: DONT_KNOW, attemptId, durationMs: 5000, itemId: first.next!.itemId },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);

    await answer({ goalId: goal.id, placement: second });

    await expect(stop()).resolves.toStrictEqual({ status: "staleAttempt" });

    await expect(
      finishGoalPlacement({
        goalId: goal.id,
        input: { answered: 0, attemptId: second.focusTest!.sitting!.id },
      }),
    ).resolves.toStrictEqual({ status: "staleAttempt" });

    await expect(readRecord(goal.id)).resolves.toMatchObject({
      sitting: { answered: 1, id: second.focusTest!.sitting!.id },
    });
  });

  it("keeps the summary and study time when released clients race on the same questions", async () => {
    const { goal, user } = await examTestGoalFixture({
      goal: PLAN_SHOWN,
      subjects: THREE_SUBJECTS,
    });

    let placement = await startSitting(goal.id);

    for (let index = 0; index < 3; index += 1) {
      const current = { given: DONT_KNOW, goalId: goal.id, placement };
      // oxlint-disable-next-line no-await-in-loop -- Both devices answer each successive question.
      const [next] = await Promise.all([answer(current), answer(current)]);
      placement = next;
    }

    await expect(readRecord(goal.id)).resolves.toMatchObject({
      sitting: { answered: 3 },
      summary: { asked: 3 },
    });

    await Promise.all([finish(goal.id), finish(goal.id)]);

    await expect(
      db.query.learningEvents.findMany({
        columns: { incorrectAnswers: true, seconds: true },
        where: { lessonKind: "focusTest", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ incorrectAnswers: 3, seconds: 90 }]);
  });

  it("resumes an interrupted Stop without allowing another answer or counting time twice", async () => {
    const { goal, user } = await examTestGoalFixture({
      goal: PLAN_SHOWN,
      subjects: THREE_SUBJECTS,
    });

    const first = await startSitting(goal.id);
    const next = await answer({ goalId: goal.id, placement: first });
    const attemptId = first.focusTest!.sitting!.id;
    const stop = () => finishGoalPlacement({ goalId: goal.id, input: { answered: 1, attemptId } });

    const interrupted = vi
      .spyOn(placementWrites, "applyPlacement")
      .mockRejectedValueOnce(new Error("interrupted"));

    try {
      await expect(stop()).rejects.toThrow("interrupted");
    } finally {
      interrupted.mockRestore();
    }

    await expect(read(goal.id)).resolves.toMatchObject({
      focusTest: { sitting: { answered: 1, id: attemptId } },
      next: null,
      status: "done",
    });

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: DONT_KNOW, attemptId, durationMs: 5000, itemId: next.next!.itemId },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });

    const retries = await Promise.all([stop(), stop()]);

    expect(retries.find((retry) => retry.status === "ready")).toMatchObject({
      completion: { finish: { answered: 1, end: "stopped" }, focusTest: { sitting: null } },
    });

    expect(retries).toContainEqual({ status: "staleAttempt" });

    await expect(listOwed(user.id)).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: goal.id, kind: "prepareGoalLessons" }),
      ]),
    );

    await expect(
      db.query.learningEvents.findMany({
        columns: { correctAnswers: true, seconds: true },
        where: { lessonKind: "focusTest", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ correctAnswers: 1, seconds: 30 }]);
  });

  it("starts the full test directly from an ended sitting and keeps its result", async () => {
    const { goal, skills, user } = await examTestGoalFixture({
      goal: PLAN_SHOWN,
      subjects: [{ name: "Biologia", questions: 10, skills: 4 }],
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

    const first = await startSitting(goal.id);
    const ended = await answerTimes({ goalId: goal.id, placement: first, times: 4 });

    expect(ended).toMatchObject({ next: null, status: "done" });

    const continued = await startSitting(goal.id);

    expect(continued).toMatchObject({
      focusTest: {
        sitting: { answered: 0, minutes: 3, questions: 6 },
        subjects: [{ asked: 4, right: 4 }],
      },
      next: expect.anything(),
      status: "asking",
    });

    await expect(readRecord(goal.id)).resolves.toMatchObject({ sitting: { kind: "continuation" } });

    await expect(
      db.query.learningEvents.findMany({ where: { lessonKind: "focusTest", userId: user.id } }),
    ).resolves.toMatchObject([{ correctAnswers: 4, seconds: 120 }]);
  });

  it("ends at its promised count; finishing it shows the result and offers the full test", async () => {
    const { goal, skills, user } = await examTestGoalFixture({
      goal: PLAN_SHOWN,
      subjects: [{ name: "Biologia", questions: 10, skills: 4 }],
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

    const flush = runDeferredWork();
    const first = await startSitting(goal.id);

    expect(first.focusTest?.sitting).toMatchObject({ minutes: 2, questions: 4 });

    const last = await answerTimes({ goalId: goal.id, placement: first, times: 4 });

    expect(last).toMatchObject({
      focusTest: { sitting: { answered: 4, minutes: 0, subject: null } },
      next: null,
      status: "done",
    });

    const completion = await finish(goal.id);
    await flush();

    expect(completion.focusTest).toMatchObject({
      checkpoint: { focus: null, lessonsSkipped: completion.testedOutPlanItemIds.length },
      offers: [{ length: "wholeCourse", minutes: 3, questions: 6 }],
      sitting: null,
      subjects: [{ asked: 4, right: 4, state: "answered" }],
    });

    expect(completion.testedOutPlanItemIds).toHaveLength(0);

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Test Finished",
        properties: expect.objectContaining({
          answered: 4,
          duration_ms: 120_000,
          end: "question_cap",
          goal_id: goal.id,
          questions: 4,
          test: "focus",
          unknowns: 0,
        }),
      }),
    );

    // The plan was already shown, so the sitting counts as study, once however often it's finished.
    const flushRetry = runDeferredWork();
    await finish(goal.id);
    await flushRetry();

    expect(
      analytics.trackServerEvent.mock.calls.filter(([event]) => event.name === "Test Finished"),
    ).toHaveLength(1);

    await expect(
      db.query.learningEvents.findMany({
        columns: { correctAnswers: true, seconds: true },
        where: { lessonKind: "focusTest", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ correctAnswers: 4, seconds: 120 }]);

    await expect(startSitting(goal.id)).resolves.toMatchObject({
      focusTest: { sitting: { answered: 0, questions: 6 } },
      status: "asking",
    });

    await expect(readRecord(goal.id)).resolves.toMatchObject({ sitting: { kind: "continuation" } });
  });

  it.each(["start", "finish"] as const)(
    "%s closes only the sitting it observed before waiting for the learner lock",
    async (action) => {
      const { goal, user } = await examTestGoalFixture({
        subjects: [{ name: "Biologia", questions: 10, skills: 4 }],
      });

      const first = await startSitting(goal.id);
      await answerTimes({ goalId: goal.id, placement: first, times: 4 });
      const before = await readRecord(goal.id);
      const successorId = randomUUID();

      const lock = holdLearnerLock({
        beforeCommit: async (tx) => {
          await tx
            .update(tables.goals)
            .set({
              details: {
                focusTest: {
                  ...before,
                  sitting: {
                    answered: 0,
                    id: successorId,
                    kind: "continuation",
                    questions: 4,
                    startedAt: new Date().toISOString(),
                  },
                },
              },
            })
            .where(eq(tables.goals.id, goal.id));
        },
        userId: user.id,
      });

      const holder = await lock.pid;

      const request = Promise.allSettled([
        action === "start" ? startSitting(goal.id) : finish(goal.id),
      ]);

      try {
        await waitForBlockedStatement(holder, LEARNER_LOCK);
      } finally {
        lock.release();
        await lock.done;
        await request;
      }

      await expect(request).resolves.toMatchObject([{ status: "fulfilled" }]);
      await expect(readRecord(goal.id)).resolves.toMatchObject({ sitting: { id: successorId } });
    },
  );

  it.each(["restore", "undo"] as const)(
    "reopens a skipped subject through %s after the other subjects settle",
    async (action) => {
      const { goal } = await shortPlanExamGoalFixture({
        goal: { ...PLAN_SHOWN, createdAt: new Date("2026-11-03T12:00:00Z") },
      });

      await expect(
        changeGoalPath({
          goalId: goal.id,
          input: {
            operations: [
              {
                areas: ["Português", "Informática", "Raciocínio", "Atualidades", "Ética"],
                kind: "skipAreas",
              },
            ],
          },
        }),
      ).resolves.toMatchObject({ status: "applied" });

      const first = await startSitting(goal.id);
      await answer({ given: DONT_KNOW, goalId: goal.id, placement: first });
      await finish(goal.id);

      await expect(readRecord(goal.id)).resolves.toMatchObject({
        summary: { complete: true, total: 1 },
      });

      await expect(
        changeGoalPath({
          goalId: goal.id,
          input: { operations: [{ areas: ["Português"], kind: "restoreAreas" }] },
        }),
      ).resolves.toMatchObject({ status: "applied" });

      if (action === "undo") {
        const again = await changeGoalPath({
          goalId: goal.id,
          input: { operations: [{ areas: ["Português"], kind: "skipAreas" }] },
        });

        if (again.status !== "applied" || !again.change) {
          throw new Error("Skip failed");
        }

        const undone = await decidePathChange({
          changeId: again.change.id,
          decision: { status: "undone" },
          goalId: goal.id,
        });

        if (undone.status !== "updated") {
          throw new Error(`Undo failed: ${undone.status}`);
        }
      }

      const beforeRead = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({
        plan: { focusTest: { state: "checked" } },
        status: "ready",
      });

      await expect(isGoalFocusTestAsking(goal.id)).resolves.toBe(true);

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toStrictEqual(beforeRead);
    },
  );

  it("ends early when the questions ready run out, and leaves the rest to sessions", async () => {
    const { goal } = await examTestGoalFixture({
      subjects: THREE_SUBJECTS.slice(0, 2).map((subject) => ({ ...subject, items: 1 })),
    });

    const first = await startSitting(goal.id);
    const last = await answerTimes({ goalId: goal.id, placement: first, times: 2 });

    expect(last).toMatchObject({
      focusTest: { sitting: { answered: 2, minutes: 2 } },
      next: null,
      status: "done",
    });
  });

  it("counts an answer whose topic a re-plan dropped, so the sitting still ends at its count", async () => {
    const { goal, plan, user } = await examTestGoalFixture({
      subjects: [{ name: "Biologia", questions: 10, skills: 4 }],
    });

    const first = await startSitting(goal.id);
    await answerTimes({ goalId: goal.id, placement: first, times: 2 });

    const { skillId: dropped } = foundRow(
      await db.query.attempts.findFirst({
        orderBy: { answeredAt: "asc" },
        where: { userId: user.id },
      }),
    );

    const graph = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const { skills, ...rest } = graph.graph as { skills: { skillId: string }[] };

    await db.transaction(async (tx) => {
      await tx
        .delete(tables.planItems)
        .where(matching.planItems({ planId: plan.id, skillId: sameAs(dropped) }));

      await tx
        .update(tables.plans)
        .set({ graph: { ...rest, skills: skills.filter((skill) => skill.skillId !== dropped) } })
        .where(eq(tables.plans.id, plan.id))
        .returning()
        .then(foundRow);
    });

    const replanned = await read(goal.id);

    expect(replanned).toMatchObject({ focusTest: { sitting: { answered: 2, questions: 4 } } });

    const last = await answerTimes({ goalId: goal.id, placement: replanned, times: 2 });

    expect(last).toMatchObject({
      focusTest: { sitting: { answered: 4 } },
      next: null,
      status: "done",
    });
  });

  it("skips for now without starting the test", async () => {
    const { goal, user } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });
    const completion = await finish(goal.id);

    expect(completion).toMatchObject({
      focusTest: { checkpoint: null, offer: { minutes: 3 }, sitting: null },
      knownSkillIds: [],
      testedOutPlanItemIds: [],
    });

    await expect(readRecord(goal.id)).resolves.toMatchObject({ sitting: null, startedAt: null });

    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "focusTest", userId: user.id }),
      ),
    ).resolves.toBe(0);
  });

  it.each([
    { answeredAt: new Date("2020-01-01T00:00:00Z"), from: "an earlier goal" },
    { answeredAt: undefined, from: "another goal studied at the same time" },
  ])("asks its questions when $from already answered some of its subjects", async (sample) => {
    const { goal, items, user } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });
    const known = items[0]!;

    await attemptFixture({
      answeredAt: sample.answeredAt,
      isPlacement: true,
      itemId: known.id,
      skillId: known.skillId,
      userId: user.id,
    });

    await expect(read(goal.id)).resolves.toMatchObject({
      focusTest: { checkpoint: null, offer: { questions: 6 } },
    });

    await expect(finish(goal.id)).resolves.toMatchObject({ focusTest: { checkpoint: null } });

    await expect(readRecord(goal.id)).resolves.toMatchObject({ summary: { asked: 0 } });

    const started = await startSitting(goal.id);

    expect(started).toMatchObject({
      focusTest: { checkpoint: null, sitting: { answered: 0, questions: 6 } },
      status: "asking",
    });

    await expect(answer({ goalId: goal.id, placement: started })).resolves.toMatchObject({
      focusTest: { checkpoint: { fromEarlierAnswers: false }, sitting: { answered: 1 } },
    });
  });

  it("has the questions written for a learner who passed placement by, owed once", async () => {
    const { goal, user } = await examTestGoalFixture({
      goal: { details: { answered: ["target", "level", "targetDate"], level: "none" } },
      subjects: THREE_SUBJECTS.map((subject) => ({ ...subject, items: 0 })),
    });

    await expect(read(goal.id)).resolves.toMatchObject({ focusTest: { offer: { minutes: 3 } } });

    const started = await startSitting(goal.id);

    expect(started).toMatchObject({
      focusTest: { sitting: { answered: 0, questions: 6 } },
      next: null,
      status: "waitingForQuestions",
    });

    await startSitting(goal.id);

    await expect(listOwed(user.id)).resolves.toStrictEqual([
      {
        input: { goalId: goal.id, waitsForNotice: true },
        key: goal.id,
        kind: "preparePlacementItems",
      },
    ]);

    await expect(
      db.query.plans
        .findFirst({ columns: { placementPreparedAt: true }, where: { goalId: goal.id } })
        .then(foundRow),
    ).resolves.toStrictEqual({ placementPreparedAt: null });
  });

  it("doesn't count a sitting's time while the plan hasn't been shown", async () => {
    const { goal, user } = await examTestGoalFixture({ subjects: THREE_SUBJECTS });

    const first = await startSitting(goal.id);
    await answer({ goalId: goal.id, placement: first });
    await finish(goal.id);

    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "focusTest", userId: user.id }),
      ),
    ).resolves.toBe(0);
  });
});
