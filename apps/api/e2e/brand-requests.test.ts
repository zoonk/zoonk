import { type APIRequestContext } from "@playwright/test";
import {
  type BrandRequestView,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { db } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { z } from "zod";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";

const ACCEPTED = 202;
const CREATED = 201;
const RUN_TIMEOUT_MS = 30_000;

const planSchema = z.object({ generationId: z.string().nullable(), goalId: z.string() });

async function waitUntilRead(
  api: APIRequestContext,
  requestId: string,
): Promise<BrandRequestView["status"]> {
  const read = () =>
    api
      .get(`/v1/brand-requests/${requestId}`)
      .then((response) => readBody({ response, schema: brandRequestViewSchema }))
      .then((request) => request.status);

  await expect.poll(read, { timeout: RUN_TIMEOUT_MS }).not.toBe("reading");

  return read();
}

function listPlanTitles(goalId: string) {
  return db.query.planItems
    .findMany({
      columns: { titleSnapshot: true },
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goalId } },
    })
    .then((items) => items.map((item) => item.titleSnapshot));
}

test.describe("A company's page", () => {
  test("takes someone from what they typed and sent to a plan that opens on it", async () => {
    const [{ organization }, { api, userId }, stranger] = await Promise.all([
      brandSiteFixture(),
      createBearerLearner({ baseURL, prefix: "brand-request" }),
      createBearerLearner({ baseURL, prefix: "brand-stranger" }),
    ]);

    const table = await sourceFixture({
      extractedText: "Hour,Visitors\n8 am,900\n9 am,12600\n10 am,8200\n",
      kind: "upload",
      mimeType: "text/csv",
      ownerId: userId,
      visibility: "private",
    });

    await learnerSourceFixture({ sourceId: table.id, userId });

    const { id } = await readBody({
      response: await api.post(`/v1/brands/${organization.slug}/requests`, {
        data: { language: "en", sourceIds: [table.id], words: "Keep my shop open on sale day" },
      }),
      schema: brandRequestViewSchema,
      status: ACCEPTED,
    });

    await expect(waitUntilRead(api, id)).resolves.toBe("helps");

    const hidden = await stranger.api.get(`/v1/brand-requests/${id}`);

    expect(hidden.status()).toBe(404);

    const started = await readBody({
      response: await api.post(`/v1/brand-requests/${id}/goals`),
      schema: planSchema,
      status: CREATED,
    });

    await expect
      .poll(() => listPlanTitles(started.goalId), { timeout: RUN_TIMEOUT_MS })
      .toStrictEqual([
        "Where you are now",
        "See what's going wrong",
        "Pick where to start",
        "Make the first change",
        "Check that it worked",
      ]);

    const again = await readBody({
      response: await api.post(`/v1/brand-requests/${id}/goals`),
      schema: planSchema,
    });

    expect(again.goalId).toBe(started.goalId);
  });

  test("says when nothing it offers helps, and starts no plan", async () => {
    const [{ organization }, { api }] = await Promise.all([
      brandSiteFixture(),
      createBearerLearner({ baseURL, prefix: "brand-beyond" }),
    ]);

    const { id } = await readBody({
      response: await api.post(`/v1/brands/${organization.slug}/requests`, {
        data: { language: "en", words: "Something beyond what they sell" },
      }),
      schema: brandRequestViewSchema,
      status: ACCEPTED,
    });

    await expect(waitUntilRead(api, id)).resolves.toBe("beyond");

    const refused = await api.post(`/v1/brand-requests/${id}/goals`);

    expect(refused.status()).toBe(422);
  });

  test("opens the tables of a spreadsheet, a document, a CSV and a PDF once it's built", async () => {
    const [{ organization }, { api }] = await Promise.all([
      brandSiteFixture(),
      createBearerLearner({ baseURL, prefix: "brand-files" }),
    ]);

    const { id } = await readBody({
      response: await api.post(`/v1/brands/${organization.slug}/requests`, {
        data: { language: "en", words: "towns.csv towns.docx towns.pdf towns.xlsx" },
      }),
      schema: brandRequestViewSchema,
      status: ACCEPTED,
    });

    await expect(waitUntilRead(api, id)).resolves.toBe("beyond");

    const request = await readBody({
      response: await api.get(`/v1/brand-requests/${id}`),
      schema: brandRequestViewSchema,
    });

    const towns = "Town 2010 2022, Harborview 1200 1450, Millbrook 860 910, Stonebridge 430 395";

    expect(request.need).toBe([towns, towns, towns, towns].join("; "));
  });
});
