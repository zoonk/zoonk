import { planBasesAdviceSchema } from "@zoonk/core/plans/plan-bases-advice-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalWithBasesFixture } from "@zoonk/testing/fixtures/plan-bases";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

test.describe("Plan choices API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("recommends the first lessons of the bases, previews a change and then saves the choices", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "plan-choices",
    });

    const {
      bases,
      goal,
      plan: saved,
    } = await goalWithBasesFixture({ days: 30, kind: "exam", userId: user.id });

    const [cells, living] = bases;
    const plan = `/v1/goals/${goal.id}/plan`;

    await prisma.plan.update({
      data: { phases: [{ kind: "practice", name: "Biology" }] },
      where: { id: saved.id },
    });

    const read = await apiContext.get(plan);
    const before = await readBody({ response: read, schema: planResponseSchema });

    expect(before.bases).toMatchObject({
      items: [
        { area: "Biology", choice: "essential", name: "Cell structure", neededFor: ["Heredity"] },
        { area: "Biology", choice: "essential", name: "Living things", neededFor: ["Ecology"] },
      ],
      knownCount: 0,
    });

    const readJson = await read.json();

    expect(readJson).not.toHaveProperty("bases.recommended");

    await expect(
      readBody({
        response: await apiContext.post(`${plan}/bases-advice`),
        schema: planBasesAdviceSchema,
      }),
    ).resolves.toStrictEqual({ daysLeft: null, ready: true, recommended: "essential" });

    const quickLessons = [cells, living].map((item) => ({
      choice: "quick" as const,
      skillId: item?.skillId ?? "",
    }));

    const preview = await apiContext.post(`${plan}/change-previews`, {
      data: { operations: [{ choices: quickLessons, kind: "setBaseChoices" }], timeZone: "UTC" },
    });

    expect(preview.status()).toBe(200);

    await expect(preview.json()).resolves.toMatchObject({
      effect: {
        lessonsAdded: expect.any(Number),
        lessonsRemoved: expect.any(Number),
        topics: expect.any(Array),
      },
      ready: true,
      unchanged: false,
    });

    const previewed = await readBody({
      response: await apiContext.get(plan),
      schema: planResponseSchema,
    });

    expect(previewed.bases?.items.map((item) => item.choice)).toStrictEqual([
      "essential",
      "essential",
    ]);

    const changed = await apiContext.post(`${plan}/changes`, {
      data: {
        operations: [
          {
            choices: [
              { choice: "quick", skillId: cells?.skillId },
              { choice: "skip", skillId: living?.skillId },
            ],
            kind: "setBaseChoices",
          },
        ],
      },
    });

    expect(changed.status()).toBe(200);

    await expect(changed.json()).resolves.toMatchObject({ status: "applied" });

    const after = await apiContext.get(plan);

    expect(after.status()).toBe(200);

    await expect(after.json()).resolves.toMatchObject({
      bases: {
        items: [
          expect.objectContaining({ choice: "quick" }),
          expect.objectContaining({ choice: "skip" }),
        ],
      },
    });

    await apiContext.dispose();
  });
});
