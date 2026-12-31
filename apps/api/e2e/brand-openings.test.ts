import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { brandOpeningSchema } from "@zoonk/core/brands/openings/contract";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture, openingFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { z } from "zod";
import { brandOpeningListSchema } from "../src/lib/openapi/schemas/brands";
import { learnerSummaryResponseSchema } from "../src/lib/openapi/schemas/learner-summary";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";
const planSchema = z.object({ generationId: z.string().nullable(), goalId: z.string() });

async function hiringCompany() {
  const { organization } = await brandSiteFixture({ name: `Harbor Kayaks ${randomUUID()}` });
  const organizationId = organization.id;

  await Promise.all([
    subscriptionFixture({ plan: "brand", referenceId: organizationId }),
    openingFixture({
      lines: { asks: ["Clear writing"], does: ["Take people out on the water"] },
      organizationId,
      slug: "guide",
      title: "Kayak Guide",
    }),
    openingFixture({ organizationId, slug: "closed", status: "closed", title: "Kayak Guide" }),
  ]);

  return {
    brandSlug: organization.slug,
    organizationId,
    path: `/v1/brands/${organization.slug}/openings`,
  };
}

test("anyone reads a company's open jobs, and only a plan needs a yes, a payer and an open job", async () => {
  const [{ brandSlug, organizationId, path }, { apiContext, user }, visitor] = await Promise.all([
    hiringCompany(),
    createAuthenticatedApiContext({ baseURL, prefix: "brand-opening" }),
    request.newContext({ baseURL }),
  ]);

  const { openings } = await readBody({
    response: await visitor.get(path),
    schema: brandOpeningListSchema,
  });

  expect(openings.map(({ slug }) => slug)).toEqual(["guide"]);

  const opening = await readBody({
    response: await visitor.get(`${path}/guide?language=en`),
    schema: brandOpeningSchema,
  });

  expect(opening).toMatchObject({
    asks: ["Clear writing"],
    isOpen: true,
    isPaidByCompany: false,
    isSharedWithCompany: true,
    sections: [
      { kind: "does", lines: [{ text: "Take people out on the water" }] },
      { kind: "asks", lines: [{ lessons: 0, text: "Clear writing" }] },
    ],
  });

  const known = `/v1/me/openings/${opening.id}/known-lines`;
  const [own, signedOutKnown] = await Promise.all([apiContext.get(known), visitor.get(known)]);

  expect(await own.json()).toEqual({ lineIds: [] });
  expect(signedOutKnown.status()).toBe(401);

  const data = { language: "en" };
  const signedOut = await visitor.post(`${path}/guide/goals`, { data });

  expect(signedOut.status()).toBe(401);

  const unpaid = await apiContext.post(`${path}/guide/goals`, { data });

  expect(unpaid.status()).toBe(402);
  expect(await unpaid.json()).toMatchObject({ error: { code: "PLUS_REQUIRED" } });

  await db
    .update(tables.brandSites)
    .set({ paysJobPrep: true })
    .where(eq(tables.brandSites.organizationId, organizationId));

  const unasked = await apiContext.post(`${path}/guide/goals`, { data });

  expect(unasked.status()).toBe(409);
  expect(await unasked.json()).toMatchObject({ error: { code: "CONSENT_NEEDED" } });

  const plan = await readBody({
    response: await apiContext.post(`${path}/guide/goals`, { data: { ...data, agreed: true } }),
    schema: planSchema,
    status: 201,
  });

  const again = await readBody({
    response: await apiContext.post(`${path}/guide/goals`, { data }),
    schema: planSchema,
  });

  expect(again.goalId).toBe(plan.goalId);

  const profile = await db.query.userLearningProfiles.findFirst({ where: { userId: user.id } });

  expect(profile?.activeGoalId).toBe(plan.goalId);

  const { summary } = await readBody({
    response: await apiContext.get("/v1/me/summary"),
    schema: learnerSummaryResponseSchema,
  });

  expect(summary.goals).toMatchObject([
    { company: { lessonsBackAt: null, slug: brandSlug }, id: plan.goalId },
  ]);

  const closed = await apiContext.post(`${path}/closed/goals`, { data });

  expect(closed.status()).toBe(409);
  expect(await closed.json()).toMatchObject({ error: { code: "OPENING_CLOSED" } });

  await Promise.all([apiContext.dispose(), visitor.dispose()]);
});
