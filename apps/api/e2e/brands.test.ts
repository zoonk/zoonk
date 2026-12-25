import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import { brandProfileSchema } from "@zoonk/core/brands/directory/contract";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import {
  brandFollowSchema,
  brandListSchema,
  brandNewsItemSchema,
  followedBrandListSchema,
  sharedCompanyListSchema,
} from "../src/lib/openapi/schemas/brands";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";
const LANGUAGE = "language=en";

/**
 * The server keeps the brand list of each language, and these companies are written past it. A
 * language nobody else lists reads them fresh.
 */
const LISTED_IN = "fr";
const FOLLOWED_IN = "de";

async function subscribedCompany(name: string) {
  const { organization } = await brandSiteFixture({ name });

  await subscriptionFixture({ plan: "brand", referenceId: organization.id });

  return organization;
}

async function readFollowed(apiContext: APIRequestContext) {
  return readBody({
    response: await apiContext.get(`/v1/me/brands?language=${FOLLOWED_IN}`),
    schema: followedBrandListSchema,
  });
}

test("anyone finds subscribed companies and brands Zoonk wrote about, never a private page", async () => {
  const key = randomUUID();
  const visitor = await request.newContext({ baseURL });

  const [company, brand, preview] = await Promise.all([
    subscribedCompany(`Harbor Kayaks ${key}`),
    brandFixture({ name: `Alder Paper ${key}` }),
    brandSiteFixture({ name: `Pond Lamps ${key}`, site: { claimedAt: null } }),
  ]);

  await courseFixture({ isPublished: true, language: LISTED_IN, organizationId: brand.id });

  const { data } = await readBody({
    response: await visitor.get(`/v1/brands?language=${LISTED_IN}&query=${key}`),
    schema: brandListSchema,
  });

  expect(data.map(({ id }) => id)).toEqual([company.id, brand.id]);

  const profile = await readBody({
    response: await visitor.get(`/v1/brands/${company.slug}?${LANGUAGE}`),
    schema: brandProfileSchema,
  });

  expect(profile).toMatchObject({ kind: "company", shelves: [] });

  const [hidden, signedOut] = await Promise.all([
    visitor.get(`/v1/brands/${preview.organization.slug}?${LANGUAGE}`),
    visitor.put(`/v1/me/brands/${company.id}/follow`, { data: {} }),
  ]);

  expect(hidden.status()).toBe(404);
  expect(signedOut.status()).toBe(401);

  await visitor.dispose();
});

test("a first follow of a company waits for a yes, and unfollowing takes it back", async () => {
  const [company, { apiContext, user }] = await Promise.all([
    subscribedCompany(`Harbor Kayaks ${randomUUID()}`),
    createAuthenticatedApiContext({ baseURL, prefix: "brand-follow" }),
  ]);

  const path = `/v1/me/brands/${company.id}/follow`;
  const before = await readFollowed(apiContext);

  expect(before.more.find(({ id }) => id === company.id)?.needsAgreement).toBe(true);

  const refused = await apiContext.put(path, { data: {} });

  expect(refused.status()).toBe(409);
  expect(await refused.json()).toMatchObject({ error: { code: "AGREEMENT_NEEDED" } });

  await readBody({
    response: await apiContext.put(path, { data: { agreed: true } }),
    schema: brandFollowSchema,
  });

  await db
    .update(tables.brandPeople)
    .set({ followedAt: new Date("2026-01-01") })
    .where(matching.brandPeople({ organizationId: company.id, userId: user.id }));

  const course = await courseFixture({
    isPublished: true,
    language: FOLLOWED_IN,
    organizationId: company.id,
  });

  const news = await readBody({
    response: await apiContext.get(`/v1/me/brands/news?language=${FOLLOWED_IN}`),
    schema: brandNewsItemSchema,
  });

  expect(news.brand).toMatchObject({ id: company.id, isNew: true, news: { courseId: course.id } });

  const seen = await apiContext.post(`/v1/me/brands/${company.id}/news-views`);

  expect(seen.status()).toBe(204);

  const after = await readFollowed(apiContext);

  expect(after.following).toMatchObject([{ id: company.id, isNew: false }]);

  await readBody({ response: await apiContext.delete(path), schema: brandFollowSchema });

  const person = foundRow(
    await db.query.brandPeople.findFirst({
      where: { organizationId: company.id, userId: user.id },
    }),
  );

  expect(person).toMatchObject({ consentedAt: null, followAgreedAt: null, followedAt: null });

  await apiContext.dispose();
});

test("someone sees the companies they share with and stops, once or twice", async () => {
  const [company, { apiContext }] = await Promise.all([
    subscribedCompany(`Harbor Kayaks ${randomUUID()}`),
    createAuthenticatedApiContext({ baseURL, prefix: "brand-sharing" }),
  ]);

  await apiContext.put(`/v1/me/brands/${company.id}/follow`, { data: { agreed: true } });

  const read = async () =>
    readBody({
      response: await apiContext.get("/v1/me/brands/sharing"),
      schema: sharedCompanyListSchema,
    });

  const shared = await read();

  expect(shared.companies).toMatchObject([{ id: company.id, name: company.name }]);

  const path = `/v1/me/brands/${company.id}/sharing`;
  const stopped = await apiContext.delete(path);
  const repeated = await apiContext.delete(path);
  const after = await read();

  expect([stopped.status(), repeated.status()]).toEqual([204, 204]);
  expect(after.companies).toEqual([]);

  await apiContext.dispose();
});
