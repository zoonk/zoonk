import { randomUUID } from "node:crypto";
import { pathChangeViewSchema } from "@zoonk/core/plans/plan-path-view-contract";
import { db, eq, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { fixtureLanguageCode } from "@zoonk/testing/fixtures/level-tests";
import { learnerGoalFixture } from "../../../packages/core/src/learner/_test-utils/learner-goal";
import { lowGuessOrderItems } from "../../../packages/core/src/learner/_test-utils/placement-tap-items";
import { languageLevelTestResultSchema } from "../src/lib/openapi/schemas/language";
import {
  placementAnswerResponseSchema,
  placementCompletionResponseSchema,
  placementResponseSchema,
} from "../src/lib/openapi/schemas/learner";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { testOutSchema } from "../src/lib/openapi/schemas/test-out";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { tapOption } from "./helpers/choices";
import { readBody } from "./helpers/response";

test("a finished placement returns an Undo ID accepted by Plan", async () => {
  const { apiContext, user } = await createAuthenticatedApiContext({
    baseURL: process.env.E2E_BASE_URL ?? "",
    prefix: "placement-finish",
  });

  try {
    const { goal, skills } = await learnerGoalFixture({
      fightsDone: true,
      itemsPerSkill: 1,
      rounds: [2],
      userId: user.id,
    });

    const banks = await Promise.all(skills.map((skill) => lowGuessOrderItems(skill.id)));
    const orders = new Map(banks.flat().map(({ item, steps }) => [item.id, steps]));
    const goalPath = `/v1/goals/${goal.id}`;
    const path = `${goalPath}/placement`;

    const plan = async () =>
      readBody({ response: await apiContext.get(`${goalPath}/plan`), schema: planResponseSchema });

    await expect(plan()).resolves.toMatchObject({
      placementTest: { kind: "learn", offer: expect.any(Object), state: "start" },
    });

    const opened = await readBody({
      response: await apiContext.post(`${path}/sittings`, { data: { length: "quick" } }),
      schema: placementResponseSchema,
    });

    expect(opened.attempt).toMatchObject({
      answered: 0,
      part: 1,
      partComplete: false,
      questions: 4,
    });

    const attemptId = opened.attempt?.id;

    if (!attemptId) {
      throw new Error("Expected an open placement test");
    }

    const answerNext = async (question: typeof opened.next): Promise<void> => {
      if (!question) {
        return;
      }

      const { itemId } = question;
      const steps = orders.get(itemId);

      const placed = await readBody({
        response: await apiContext.post(`${path}/answers`, {
          data: {
            answer: steps
              ? { order: steps.map((step) => question.options?.indexOf(step) ?? -1) }
              : tapOption(question.options),
            attemptId,
            durationMs: 1000,
            itemId,
          },
        }),
        schema: placementAnswerResponseSchema,
      });

      expect(placed.isCorrect).toBe(true);

      await answerNext(placed.placement.next);
    };

    await answerNext(opened.next);

    const finish = async () =>
      readBody({
        response: await apiContext.post(`${path}/completion`, { data: { attemptId, part: 1 } }),
        schema: placementCompletionResponseSchema,
      });

    const completed = await finish();

    expect(completed).toMatchObject({
      changeId: expect.any(String),
      finish: { answered: expect.any(Number), lessonsSkipped: 1, unknowns: 0 },
      lessonsSkipped: 1,
      result: {
        changeId: expect.any(String),
        course: { done: 0, lessons: 2, skipped: 1 },
        nextLesson: { title: expect.any(String) },
      },
    });

    await expect(plan()).resolves.toMatchObject({
      placementTest: { kind: "learn", result: completed.result, state: "result" },
    });

    const { changeId } = completed;

    await expect(finish()).resolves.toMatchObject({ changeId });

    const undone = await apiContext.post(`${goalPath}/plan/changes/${changeId}`, {
      data: { status: "undone" },
    });

    await readBody({ response: undone, schema: pathChangeViewSchema });

    await expect(plan()).resolves.toMatchObject({
      placementTest: { result: { lessonsSkipped: 0 } },
    });
  } finally {
    await apiContext.dispose();
  }
});

test("language placement keeps the level result while the next test-out is preparing", async () => {
  const { apiContext, user } = await createAuthenticatedApiContext({
    baseURL: process.env.E2E_BASE_URL ?? "",
    prefix: "level-test-finish",
  });

  try {
    const { goal, items, lessons, skills } = await languageGoalFixture({ userId: user.id });
    const attemptId = randomUUID();
    const pair = { language: fixtureLanguageCode(), targetLanguage: "en" };
    const ahead = items.slice(2);

    await Promise.all([
      db
        .update(tables.goals)
        .set({
          ...pair,
          details: {
            level: "B1",
            levelTest: { attempt: { attemptId, length: "quick", start: 2 } },
          },
        })
        .where(eq(tables.goals.id, goal.id)),
      db
        .insert(tables.languageLevelTests)
        .values({
          ...pair,
          content: {
            confirmations: [],
            questions: [
              {
                answerIndex: 0,
                id: "reading-1",
                level: "B1",
                options: ["a", "b", "c", "d"],
                passage: "The library opens late today.",
                question: "What does the sign say?",
                skill: "reading",
              },
            ],
          },
          model: "fixture",
          promptVersion: "fixture",
          runId: "fixture",
        }),
      db
        .update(tables.skills)
        .set({ cefrLevel: "B2" })
        .where(matching.skills({ id: { in: skills.slice(2).map(({ id }) => id) } })),
      db
        .update(tables.planItems)
        .set({ chapterId: null, lessonId: null, lessons: 1 })
        .where(matching.planItems({ id: { in: ahead.map(({ id }) => id) } })),
    ]);

    const goalPath = `/v1/goals/${goal.id}`;
    const path = `${goalPath}/language-level-test`;

    const finish = async () =>
      readBody({
        response: await apiContext.post(`${path}/completions`, { data: { attemptId } }),
        schema: languageLevelTestResultSchema,
      });

    const finished = await finish();
    const nextLesson = { id: lessons[0]!.id, title: lessons[0]!.title };

    expect(finished.result).toMatchObject({
      attemptId,
      changeId: null,
      lessonsSkipped: 0,
      nextLesson,
    });

    await expect(finish()).resolves.toStrictEqual(finished);

    const placement = async () => {
      const plan = await readBody({
        response: await apiContext.get(`${goalPath}/plan`),
        schema: planResponseSchema,
      });

      return plan.placementTest;
    };

    await expect(placement()).resolves.toMatchObject({ result: { attemptId, nextLesson } });

    // The B2 test-out is offered once the start lessons the finish owes put its lessons on the path.
    await expect
      .poll(async () => {
        const read = await placement();
        return read?.kind === "language" ? read.nextTestOutLevel : null;
      })
      .toBe("B2");

    const writing = await apiContext.post(`${goalPath}/test-outs`, { data: { level: "B2" } });

    const testOut = await readBody({ response: writing, schema: testOutSchema, status: 202 });

    expect(testOut).toMatchObject({
      generationId: expect.any(String),
      level: "B2",
      questions: [],
      total: 0,
    });

    const empty = await apiContext.post(`${goalPath}/test-outs/${testOut.id}/completions`);

    expect(empty.status()).toBe(404);
  } finally {
    await apiContext.dispose();
  }
});
