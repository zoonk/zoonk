import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { getUsageRule } from "@zoonk/core/entitlements/limits";
import { closeDatabase, db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { createGuest } from "./helpers/bearer";

const GUEST_DAILY_HELP = getUsageRule({ kind: "assist", tier: "guest" }).day ?? 0;

function uniqueSentence() {
  return `Ciao, questa è la frase ${uniqueTag()}.`;
}

function storedClip({ language, text }: { language: string; text: string }) {
  return mediaAssetFixture({
    durationMs: 1900,
    kind: "audio",
    language,
    reuseKey: getSpeechClipKey({ language, text }),
    url: `https://audio.test/${randomUUID()}.mp3`,
  });
}

test.describe("Speech clips API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const apiContext = await request.newContext({ baseURL });

    const response = await apiContext.post("/v1/speech-clips", {
      data: { language: "it", text: "Ciao" },
    });

    expect(response.status()).toBe(401);

    await apiContext.dispose();
  });

  test("plays a learner's own words from their private clip, through the file route", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "speech-personal",
    });

    const text = uniqueSentence();
    const filePath = `audio/${user.id}/it-${randomUUID()}.mp3`;

    const clip = await mediaAssetFixture({
      durationMs: 1700,
      kind: "audio",
      language: "it",
      ownerId: user.id,
      reuseKey: getSpeechClipKey({ language: "it", ownerId: user.id, text }),
      url: `https://store.private.blob.vercel-storage.com/${filePath}`,
      visibility: "private",
    });

    const [personal, shared] = await Promise.all([
      apiContext.post("/v1/speech-clips", { data: { language: "it", personal: true, text } }),
      storedClip({ language: "it", text }).then(() =>
        apiContext.post("/v1/speech-clips", { data: { language: "it", text } }),
      ),
    ]);

    const body = await personal.json();

    expect(body).toMatchObject({ id: clip.id });
    expect(new URL(body.url).pathname).toBe(`/v1/files/${filePath}`);

    await expect(shared.json()).resolves.not.toMatchObject({ id: clip.id });

    await apiContext.dispose();
  });

  test("plays a prepared long placement passage without generating a new clip", async () => {
    const { apiContext } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "speech-prepared",
    });

    const text = `${uniqueSentence()} `.repeat(20);
    const clip = await storedClip({ language: "it", text });
    const response = await apiContext.post("/v1/speech-clips", { data: { language: "it", text } });

    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ id: clip.id, url: clip.url });

    await apiContext.dispose();
  });

  test("refuses a language without a voice, empty text and text too long for one clip", async () => {
    const { apiContext } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "speech-invalid",
    });

    const responses = await Promise.all([
      apiContext.post("/v1/speech-clips", { data: { language: "xx", text: "Ciao" } }),
      apiContext.post("/v1/speech-clips", { data: { language: "it", text: "   " } }),
      apiContext.post("/v1/speech-clips", { data: { language: "it", text: "a".repeat(601) } }),
      apiContext.post("/v1/speech-clips", { data: { text: "Ciao" } }),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([400, 400, 400, 400]);

    await expect(responses[0]?.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    await apiContext.dispose();
  });

  test("asks a guest who used today's help to sign up for a new clip, but still plays stored ones", async () => {
    const guest = await createGuest(baseURL);
    const stored = uniqueSentence();

    const [clip] = await Promise.all([
      storedClip({ language: "es", text: stored }),
      usageRecordsFixture({
        count: GUEST_DAILY_HELP,
        createdAt: new Date(),
        kind: "assist",
        userId: guest.userId,
      }),
    ]);

    const [fresh, heard] = await Promise.all([
      guest.guestApi.post("/v1/speech-clips", { data: { language: "es", text: uniqueSentence() } }),
      guest.guestApi.post("/v1/speech-clips", { data: { language: "es", text: stored } }),
    ]);

    expect(fresh.status()).toBe(403);

    await expect(fresh.json()).resolves.toMatchObject({
      error: { code: "USAGE_LIMIT_REACHED", details: { limit: { tier: "guest" } } },
    });

    expect(heard.status()).toBe(200);
    await expect(heard.json()).resolves.toMatchObject({ id: clip.id, url: clip.url });

    await guest.guestApi.dispose();
  });

  test("says no voice could read a new clip when text-to-speech fails, and stores nothing", async () => {
    const { apiContext } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "speech-unavailable",
    });

    // Model calls fail during E2E runs before they leave the server, as an outage would.
    const text = uniqueSentence();

    const response = await apiContext.post("/v1/speech-clips", { data: { language: "it", text } });

    expect(response.status()).toBe(503);

    await expect(response.json()).resolves.toMatchObject({ error: { code: "SPEECH_UNAVAILABLE" } });

    await expect(
      db.$count(
        tables.mediaAssets,
        eq(tables.mediaAssets.reuseKey, getSpeechClipKey({ language: "it", text })),
      ),
    ).resolves.toBe(0);

    await apiContext.dispose();
  });
});
