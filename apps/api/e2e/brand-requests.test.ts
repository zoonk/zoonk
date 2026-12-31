import { randomUUID } from "node:crypto";
import { brandRequestSchema } from "@/lib/openapi/schemas/brand-requests";
import { request } from "@playwright/test";
import { db } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";
const CREATED = 201;

test.describe("What an app in the stores sends a company", () => {
  test("reaches the company once, and is answered at once as nothing it offers helps", async () => {
    const [{ organization }, { api, userId }] = await Promise.all([
      brandSiteFixture(),
      createBearerLearner({ baseURL, prefix: "brand-request" }),
    ]);

    const words = "Keep my shop open on sale day";
    const path = `/v1/brands/${organization.slug}/requests`;
    const data = { language: "en", sourceIds: [randomUUID()], timeZone: "UTC", words };

    const sent = await readBody({
      response: await api.post(path, { data }),
      schema: brandRequestSchema,
      status: CREATED,
    });

    expect(sent).toMatchObject({
      company: { name: organization.name, slug: organization.slug },
      files: [],
      generationId: null,
      products: [],
      status: "beyond",
      words,
    });

    // The iPhone app reads it again before it shows it.
    const read = await readBody({
      response: await api.get(`/v1/brand-requests/${sent.id}`),
      schema: brandRequestSchema,
    });

    expect(read).toStrictEqual(sent);

    const changed = await readBody({
      response: await api.post(path, { data: { ...data, replacing: sent.id } }),
      schema: brandRequestSchema,
      status: CREATED,
    });

    expect(changed.id).toBe(sent.id);

    await expect(
      db.query.brandProblems.findFirst({ where: { id: sent.id } }),
    ).resolves.toMatchObject({ askCount: 1, fromVisitor: true, title: words });

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { userId } }),
    ).resolves.toBeUndefined();
  });

  test("goes nowhere without words, a login or a company", async () => {
    const [{ organization, problem }, { api }, anonymous] = await Promise.all([
      brandSiteFixture(),
      createBearerLearner({ baseURL, prefix: "brand-refused" }),
      request.newContext({ baseURL }),
    ]);

    const path = `/v1/brands/${organization.slug}/requests`;
    const file = randomUUID();

    const [onlyFile, signedOut, nowhere, theirs] = await Promise.all([
      api.post(path, { data: { language: "en", sourceIds: [file] } }),
      anonymous.post(path, { data: { language: "en", words: "Bake bread" } }),
      api.post(`/v1/brands/${randomUUID()}/requests`, {
        data: { language: "en", words: "Bake bread" },
      }),
      // A company's own list of what it's asked is never read by its ids.
      api.get(`/v1/brand-requests/${problem.id}`),
    ]);

    await anonymous.dispose();

    expect(onlyFile.status()).toBe(422);

    await expect(onlyFile.json()).resolves.toMatchObject({
      error: { code: "MATERIAL_UNAVAILABLE", details: { sourceIds: [file] } },
    });

    expect([signedOut, nowhere, theirs].map((response) => response.status())).toStrictEqual([
      401, 404, 404,
    ]);

    await expect(
      db.query.brandProblems.findFirst({
        where: { fromVisitor: true, organizationId: organization.id },
      }),
    ).resolves.toBeUndefined();
  });
});
