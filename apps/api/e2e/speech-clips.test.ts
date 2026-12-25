import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { createAuthenticatedApiContext } from "./helpers/auth";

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
    await prisma.$disconnect();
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
});
