import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import {
  brandFollowSchema,
  brandFollowStateSchema,
  brandListSchema,
  brandNewsItemSchema,
  brandProductSchema,
  brandProfileSchema,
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

test("anyone finds companies and brands Zoonk wrote about, never a private page", async () => {
  const key = randomUUID();
  const visitor = await request.newContext({ baseURL });

  const [company, free, brand, preview] = await Promise.all([
    subscribedCompany(`Harbor Kayaks ${key}`),
    brandSiteFixture({ name: `Amber Tiles ${key}` }),
    brandFixture({ name: `Alder Paper ${key}` }),
    brandSiteFixture({ name: `Pond Lamps ${key}`, site: { claimedAt: null } }),
  ]);

  const product = await productFixture({ name: "Alder Pads", organizationId: brand.id });

  const course = await courseFixture({
    isPublished: true,
    language: LISTED_IN,
    organizationId: brand.id,
    productId: product.id,
  });

  const { data } = await readBody({
    response: await visitor.get(`/v1/brands?language=${LISTED_IN}&query=${key}`),
    schema: brandListSchema,
  });

  expect(data.map(({ id }) => id)).toEqual([company.id, free.organization.id, brand.id]);

  const profile = await readBody({
    response: await visitor.get(`/v1/brands/${company.slug}?${LANGUAGE}`),
    schema: brandProfileSchema,
  });

  expect(profile).toMatchObject({ allCourses: [], isClaimed: true, kind: "company", shelves: [] });

  const written = await readBody({
    response: await visitor.get(`/v1/brands/${brand.slug}?language=${LISTED_IN}`),
    schema: brandProfileSchema,
  });

  // The apps in the stores open these from the catalog.
  expect(written).toMatchObject({
    allCourses: [{ byZoonk: true, id: course.id }],
    courses: [{ id: course.id }],
    isClaimed: false,
    kind: "zoonk",
  });

  const made = await readBody({
    response: await visitor.get(
      `/v1/brands/${brand.slug}/products/${product.slug}?language=${LISTED_IN}`,
    ),
    schema: brandProductSchema,
  });

  expect(made).toMatchObject({ brand: { id: brand.id }, courses: [{ id: course.id }] });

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
    .update(tables.follows)
    .set({ followedAt: new Date("2026-01-01") })
    .where(matching.follows({ organizationId: company.id, userId: user.id }));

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

  expect(person).toMatchObject({ consentedAt: null, followAgreedAt: null });

  await apiContext.dispose();
});

test("one yes covers a company and its products, until nothing of it is followed", async () => {
  const [{ organization, product }, { apiContext }] = await Promise.all([
    brandSiteFixture({ name: `Harbor Kayaks ${randomUUID()}` }),
    createAuthenticatedApiContext({ baseURL, prefix: "product-follow" }),
  ]);

  await subscriptionFixture({ plan: "brand", referenceId: organization.id });

  const brandPath = `/v1/me/brands/${organization.id}/follow`;
  const productPath = `/v1/me/products/${product.id}/follow`;

  const readState = async (path: string) =>
    readBody({ response: await apiContext.get(path), schema: brandFollowStateSchema });

  const send = async (response: ReturnType<typeof apiContext.get>) => (await response).status();

  expect(await send(apiContext.put(productPath, { data: {} }))).toBe(409);
  expect(await send(apiContext.put(productPath, { data: { agreed: true } }))).toBe(200);
  expect(await readState(brandPath)).toEqual({ following: false, needsAgreement: false });
  expect(await send(apiContext.put(brandPath, { data: {} }))).toBe(200);

  expect(await send(apiContext.delete(productPath))).toBe(200);
  expect(await readState(brandPath)).toEqual({ following: true, needsAgreement: false });
  expect(await send(apiContext.post(`/v1/me/products/${product.id}/news-views`))).toBe(404);

  expect(await send(apiContext.delete(brandPath))).toBe(200);
  expect(await readState(productPath)).toEqual({ following: false, needsAgreement: true });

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
