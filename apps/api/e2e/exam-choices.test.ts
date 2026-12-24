import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request } from "@playwright/test";
import { closeDatabase, db, foundRow } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { isJsonObject } from "@zoonk/utils/json";
import { planChangeResultSchema } from "../src/lib/openapi/schemas/plan-change-results";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

const FOREIGN = "Língua Estrangeira";
const SPANISH = "Língua Espanhola";
const TIME_ZONE = "America/Sao_Paulo";

async function createChoiceGoal(userId: string) {
  const citation = { passage: "Língua Estrangeira (Inglês ou Espanhol)", sourceId: "notice" };
  const option = { choiceGroup: FOREIGN, citation, questions: 5, topics: [], weight: null };

  const id = randomUUID();

  const blueprint = await examBlueprintFixture({
    id,
    language: "pt",
    name: `Exam ${id}`,
    structure: {
      formats: [],
      mock: null,
      rules: [],
      subjects: [
        { ...option, name: "Língua Inglesa", shortName: "Inglês" },
        { ...option, name: SPANISH, shortName: "Espanhol" },
      ],
    },
  });

  const goal = await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId });
  await planFixture({ goalId: goal.id });

  return goal;
}

async function loadPicks(goalId: string): Promise<unknown> {
  const plan = foundRow(await db.query.plans.findFirst({ where: { goalId } }));
  return isJsonObject(plan.settings) ? (plan.settings.examChoices ?? []) : null;
}

test.describe("Exam choices API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const apiContext = await request.newContext({ baseURL });

    const response = await apiContext.post(`/v1/goals/${randomUUID()}/plan/exam-choices`, {
      data: { group: FOREIGN, subjects: [SPANISH] },
    });

    expect(response.status()).toBe(401);

    await apiContext.dispose();
  });

  test("keeps the option the learner takes, which the plan then lists as picked", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "exam-choices",
    });

    const goal = await createChoiceGoal(user.id);

    const before = await readBody({
      response: await apiContext.get(`/v1/goals/${goal.id}/plan`),
      schema: planResponseSchema,
    });

    expect(before.examChoices).toStrictEqual([
      {
        group: FOREIGN,
        leftOut: {
          examPoints: null,
          examQuestions: null,
          name: FOREIGN,
          points: null,
          questions: null,
        },
        options: [
          { fixedPick: null, name: "Língua Inglesa", shortName: "Inglês" },
          { fixedPick: null, name: SPANISH, shortName: "Espanhol" },
        ],
        required: true,
        subjects: [],
        take: 1,
      },
    ]);

    const picked = await readBody({
      response: await apiContext.post(`/v1/goals/${goal.id}/plan/exam-choices`, {
        data: { group: FOREIGN, subjects: [SPANISH], timeZone: TIME_ZONE },
      }),
      schema: planChangeResultSchema,
    });

    expect(picked).toMatchObject({ change: null, status: "applied" });

    const calls = join(tmpdir(), `zoonk-exam-words-${goal.examBlueprintId}`);

    expect(await readFile(calls, "utf8")).toBe("call\n");

    await rm(calls);

    await expect(loadPicks(goal.id)).resolves.toStrictEqual([
      { group: "Foreign language", subjects: ["Spanish language"] },
    ]);

    const after = await readBody({
      response: await apiContext.get(`/v1/goals/${goal.id}/plan`),
      schema: planResponseSchema,
    });

    expect(after.examChoices[0]?.subjects).toStrictEqual(["Spanish language"]);

    await apiContext.dispose();
  });

  test("refuses an option the exam doesn't offer, and another learner's goal", async () => {
    const [{ apiContext, user }, other] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "exam-choices-invalid" }),
      createAuthenticatedApiContext({ baseURL, prefix: "exam-choices-other" }),
    ]);

    const goal = await createChoiceGoal(user.id);

    const unknown = await apiContext.post(`/v1/goals/${goal.id}/plan/exam-choices`, {
      data: { group: FOREIGN, subjects: ["Língua Francesa"] },
    });

    expect(unknown.status()).toBe(422);

    await expect(unknown.json()).resolves.toMatchObject({
      error: { code: "PLAN_CHANGE_INVALID", details: { reason: "unknownOption" } },
    });

    const foreign = await other.apiContext.post(`/v1/goals/${goal.id}/plan/exam-choices`, {
      data: { group: FOREIGN, subjects: [SPANISH] },
    });

    expect(foreign.status()).toBe(404);
    await expect(loadPicks(goal.id)).resolves.toStrictEqual([]);

    await rm(join(tmpdir(), `zoonk-exam-words-${goal.examBlueprintId}`));
    await Promise.all([apiContext.dispose(), other.apiContext.dispose()]);
  });
});
