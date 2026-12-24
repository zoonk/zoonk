import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { getUsageRule } from "@zoonk/core/entitlements/limits";
import {
  mindMapShareSchema,
  ownMindMapSchema,
  ownMindMapsSchema,
  publicMindMapSchema,
  sharedMindMapSchema,
} from "@zoonk/core/mind-maps/own-map-contract";
import { onboardingMissionsSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { closeDatabase, db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { createBearerLearner, createGuest } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const CONFLICT = 409;
const FORBIDDEN = 403;
const NO_CONTENT = 204;
const NOT_FOUND = 404;

const GUEST_DAILY_HELP = getUsageRule({ kind: "assist", tier: "guest" }).day ?? 0;

const STRUCTURE = {
  branches: ["Light", "Chlorophyll", "Sugar"].map((title) => ({
    drawing: "a leaf",
    explanation: `${title} in one sentence.`,
    points: [`A point on ${title}`],
    title,
  })),
  centralIdea: "Plants turn light into food.",
  comparison: null,
  summary: "Leaves make sugar from light, water and air.",
  title: "Photosynthesis",
};

const savedSchema = z.object({ mindMap: ownMindMapSchema });

const requestedSchema = savedSchema.extend({
  onboardingMissions: onboardingMissionsSchema.nullable(),
});

/** A finished map as a drawing run leaves it; its picture is never read, so no Blob store is needed. */
function drawnMap({ ownerId, title }: { ownerId?: string; title: string }) {
  const key = normalizeString(title);

  return db
    .insert(tables.mindMaps)
    .values({
      generatedAt: new Date(),
      identityKey: ownerId ? `${ownerId}:${key}` : key,
      imageCheckedAt: new Date(),
      imageHeight: 900,
      imageUrl: `https://blob.test/${randomUUID()}.webp`,
      imageWidth: 1600,
      language: "en",
      normalizedTitle: key,
      ownerId: ownerId ?? null,
      scope: `${title}, for school`,
      slug: ownerId ? null : `${key.replaceAll(" ", "-")}-${uniqueTag(6)}`,
      status: "completed",
      structure: STRUCTURE,
      thumbnailUrl: `https://blob.test/${randomUUID()}-thumb.webp`,
      title,
      visibility: ownerId ? "private" : "public",
    })
    .returning()
    .then(foundRow);
}

/** A private map the learner made from their own material, as their list holds it. */
async function privateMap(userId: string) {
  const map = await drawnMap({ ownerId: userId, title: `My notes ${uniqueTag(6)}` });

  const row = foundRow(
    await db
      .insert(tables.learnerMindMaps)
      .values({
        clientKey: randomUUID(),
        inputHash: randomUUID(),
        language: "en",
        mindMapId: map.id,
        status: "linked",
        title: map.title,
        userId,
        words: "Map my biology notes",
      })
      .returning(),
  );

  return { map, row };
}

test.describe("Standalone mind maps API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("opens a public map made under the very words typed, once per submit, and lists, opens and deletes it", async () => {
    const learner = await createBearerLearner({ baseURL, prefix: "mind-map-exact" });
    const map = await drawnMap({ title: `Photosynthesis ${uniqueTag(6)}` });
    const clientKey = randomUUID();
    const submit = { clientKey, language: "en", words: map.title.toUpperCase() };

    const made = await readBody({
      response: await learner.api.post("/v1/mind-maps", { data: submit }),
      schema: requestedSchema,
    });

    const again = await readBody({
      response: await learner.api.post("/v1/mind-maps", { data: submit }),
      schema: requestedSchema,
    });

    const conflict = await learner.api.post("/v1/mind-maps", {
      data: { ...submit, words: "Cell division" },
    });

    expect(made.mindMap).toMatchObject({
      outline: expect.objectContaining({ centralIdea: STRUCTURE.centralIdea }),
      slug: map.slug,
      status: "ready",
      title: map.title,
      visibility: "public",
      words: submit.words,
    });

    expect({ again: again.mindMap.id, conflict: conflict.status() }).toStrictEqual({
      again: made.mindMap.id,
      conflict: CONFLICT,
    });

    const [listResponse, openResponse, usage] = await Promise.all([
      learner.api.get("/v1/mind-maps"),
      learner.api.get(`/v1/mind-maps/${made.mindMap.id}`),
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, learner.userId)),
    ]);

    const listed = await readBody({ response: listResponse, schema: ownMindMapsSchema });
    const opened = await readBody({ response: openResponse, schema: ownMindMapSchema });

    expect({
      listed: listed.mindMaps.map((item) => item.id),
      opened: opened.id,
      usage,
    }).toStrictEqual({ listed: [made.mindMap.id], opened: made.mindMap.id, usage: 0 });

    const deleted = await learner.api.delete(`/v1/mind-maps/${made.mindMap.id}`);
    const afterDelete = await learner.api.get(`/v1/mind-maps/${made.mindMap.id}`);

    expect([deleted.status(), afterDelete.status()]).toStrictEqual([NO_CONTENT, NOT_FOUND]);

    await expect(db.$count(tables.mindMaps, eq(tables.mindMaps.id, map.id))).resolves.toBe(1);

    await learner.api.dispose();
  });

  test("refuses a guest past today's help before reading their words", async () => {
    const guest = await createGuest(baseURL);

    await usageRecordsFixture({
      count: GUEST_DAILY_HELP,
      createdAt: new Date(),
      kind: "assist",
      userId: guest.userId,
    });

    const response = await guest.guestApi.post("/v1/mind-maps", {
      data: { clientKey: randomUUID(), language: "en", words: `Volcanoes ${uniqueTag(6)}` },
    });

    expect(response.status()).toBe(FORBIDDEN);

    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "USAGE_LIMIT_REACHED",
        details: { limit: { period: "day", resource: "assist", tier: "guest" } },
      },
    });

    await expect(
      db.$count(tables.learnerMindMaps, eq(tables.learnerMindMaps.userId, guest.userId)),
    ).resolves.toBe(0);

    await guest.guestApi.dispose();
  });

  test("opens a public map's page with no account and saves it to a learner's maps", async () => {
    const map = await drawnMap({ title: `Volcanoes ${uniqueTag(6)}` });
    const anonymous = await request.newContext({ baseURL });
    const learner = await createBearerLearner({ baseURL, prefix: "mind-map-save" });
    const slug = map.slug ?? "";

    const [pageResponse, missing, anonymousSave] = await Promise.all([
      anonymous.get(`/v1/library/mind-maps/${slug}`),
      anonymous.get(`/v1/library/mind-maps/${slug}-missing`),
      anonymous.post(`/v1/library/mind-maps/${slug}/save`),
    ]);

    const page = await readBody({ response: pageResponse, schema: publicMindMapSchema });

    expect({ missing: missing.status(), save: anonymousSave.status() }).toStrictEqual({
      missing: NOT_FOUND,
      save: 401,
    });

    expect(page).toMatchObject({
      image: { height: map.imageHeight, width: map.imageWidth },
      slug,
      status: "ready",
      title: map.title,
    });

    const saves = await Promise.all(
      [0, 1].map(async () =>
        readBody({
          response: await learner.api.post(`/v1/library/mind-maps/${slug}/save`),
          schema: savedSchema,
        }),
      ),
    );

    const listed = await readBody({
      response: await learner.api.get("/v1/mind-maps"),
      schema: ownMindMapsSchema,
    });

    expect({
      ids: new Set(saves.map((save) => save.mindMap.id)).size,
      listed: listed.mindMaps.map((item) => ({ slug: item.slug, title: item.title })),
    }).toStrictEqual({ ids: 1, listed: [{ slug, title: map.title }] });

    await Promise.all([anonymous.dispose(), learner.api.dispose()]);
  });

  test("shares a private map by link until sharing stops, and hides it from every other account", async () => {
    const [owner, stranger] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "mind-map-owner" }),
      createBearerLearner({ baseURL, prefix: "mind-map-stranger" }),
    ]);

    const anonymous = await request.newContext({ baseURL });
    const { map, row } = await privateMap(owner.userId);

    const { shareCode } = await readBody({
      response: await owner.api.post(`/v1/mind-maps/${row.id}/share`),
      schema: mindMapShareSchema,
    });

    const code = shareCode ?? "";

    const shared = await readBody({
      response: await anonymous.get(`/v1/shared/mind-maps/${code}`),
      schema: sharedMindMapSchema,
    });

    expect(shared).toStrictEqual({
      image: { height: map.imageHeight, width: map.imageWidth },
      outline: expect.objectContaining({ centralIdea: STRUCTURE.centralIdea }),
      status: "ready",
      title: map.title,
    });

    const strangers = await Promise.all([
      stranger.api.get(`/v1/mind-maps/${row.id}`),
      stranger.api.post(`/v1/mind-maps/${row.id}/share`),
      stranger.api.delete(`/v1/mind-maps/${row.id}/share`),
      stranger.api.delete(`/v1/mind-maps/${row.id}`),
    ]);

    const listedForStranger = await readBody({
      response: await stranger.api.get("/v1/mind-maps"),
      schema: ownMindMapsSchema,
    });

    expect({
      listed: listedForStranger.mindMaps,
      statuses: strangers.map((response) => response.status()),
    }).toStrictEqual({ listed: [], statuses: [404, 404, 404, 404] });

    const stopped = await owner.api.delete(`/v1/mind-maps/${row.id}/share`);

    const afterStop = await Promise.all([
      anonymous.get(`/v1/shared/mind-maps/${code}`),
      anonymous.get(`/v1/shared/mind-maps/${code}/image`),
      anonymous.get(`/v1/shared/mind-maps/${code}/image?size=thumbnail`),
    ]);

    expect({
      afterStop: afterStop.map((response) => response.status()),
      stopped: stopped.status(),
    }).toStrictEqual({ afterStop: [404, 404, 404], stopped: NO_CONTENT });

    const reshared = await readBody({
      response: await owner.api.post(`/v1/mind-maps/${row.id}/share`),
      schema: mindMapShareSchema,
    });

    expect(reshared.shareCode).not.toBe(code);

    await Promise.all([owner.api.dispose(), stranger.api.dispose(), anonymous.dispose()]);
  });
});
