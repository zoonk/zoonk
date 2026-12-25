import { focusTestSummarySchema } from "@zoonk/core/learner/placement/focus-test-contract";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  placementAnswerResponseSchema,
  placementCompletionResponseSchema,
  placementResponseSchema,
} from "../src/lib/openapi/schemas/learner";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createGuest } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test("Focus test API saves a guest's answers, resumes, and continues without a usage claim", async () => {
  const { guestApi: api, userId } = await createGuest(process.env.E2E_BASE_URL ?? "");
  const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId });
  const skills = await Promise.all([skillFixture(), skillFixture()]);

  await planFixture({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill, index) => ({
        area: `Subject ${index + 1}`,
        lessons: 1,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
    items: skills.map((skill) => ({ skillId: skill.id })),
    placementPreparedAt: new Date(),
  });

  await Promise.all(
    skills.map((skill) => itemFixture({ content: choiceItemContent(), skillId: skill.id })),
  );

  const path = `/v1/goals/${goal.id}/placement`;

  const initial = await readBody({
    response: await api.get(path),
    schema: placementResponseSchema,
  });

  expect(initial).toMatchObject({
    focusTest: {
      offer: { minutes: 3, questions: 6 },
      sitting: null,
      subjects: [{ asked: 0 }, { asked: 0 }],
    },
    next: null,
  });

  const opened = await readBody({
    response: await api.post(`${path}/sittings`, { data: {} }),
    schema: placementResponseSchema,
  });

  expect(opened.focusTest?.sitting).toMatchObject({ answered: 0, questions: 6 });

  const input = { answer: { dontKnow: true }, durationMs: 10_000, itemId: opened.next?.itemId };

  const responses = await Promise.all([
    api.post(`${path}/answers`, { data: input }),
    api.post(`${path}/answers`, { data: input }),
  ]);

  const saved = await Promise.all(
    responses.map((response) => readBody({ response, schema: placementAnswerResponseSchema })),
  );

  expect(saved.map((answer) => answer.placement.focusTest?.sitting?.answered)).toStrictEqual([
    1, 1,
  ]);

  await expect(db.$count(tables.attempts, eq(tables.attempts.userId, userId))).resolves.toBe(1);

  const resumed = await readBody({
    response: await api.get(path),
    schema: placementResponseSchema,
  });

  expect(resumed.focusTest?.sitting).toMatchObject({ answered: 1, minutes: 3, questions: 6 });

  const completion = await readBody({
    response: await api.post(`${path}/completion`, { data: {} }),
    schema: placementCompletionResponseSchema,
  });

  expect(completion.focusTest).toMatchObject({ checkpoint: { lessonsSkipped: 0 }, sitting: null });

  expect(completion.focusTest?.subjects.map(({ colorKey, key }) => [key, colorKey])).toStrictEqual(
    initial.focusTest?.subjects.map(({ colorKey, key }) => [key, colorKey]),
  );

  expect(completion.finish).toMatchObject({ answered: 1, end: "stopped", unknowns: 1 });
  expect(completion).not.toHaveProperty("celebration");

  const plan = await readBody({
    response: await api.get(`/v1/goals/${goal.id}/plan`),
    schema: planResponseSchema,
  });

  expect(plan).toMatchObject({
    focusTest: { sitting: null, state: "checked" },
    placementTest: null,
  });

  const continued = await readBody({
    response: await api.post(`${path}/sittings`, { data: {} }),
    schema: placementResponseSchema,
  });

  expect(continued.focusTest?.sitting).toMatchObject({ answered: 0 });

  const dismissed = await readBody({
    response: await api.patch(path, { data: { suggestion: "dismissed" } }),
    schema: focusTestSummarySchema,
  });

  expect(dismissed.sitting).toMatchObject({ answered: 0 });

  const [empty, basics] = await Promise.all([
    api.patch(path, { data: {} }),
    api.post(`${path}/completion`, { data: { fromScratch: true } }),
  ]);

  expect(empty.status()).toBe(400);
  expect(basics.status()).toBe(422);

  await expect(
    db.$count(tables.usageRecords, eq(tables.usageRecords.userId, userId)),
  ).resolves.toBe(0);

  await api.dispose();
});
