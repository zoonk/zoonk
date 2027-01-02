import { randomUUID } from "node:crypto";
import { format } from "node:util";
import { put } from "@vercel/blob";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { companyLearner, payingCompany } from "../_test-utils/company-learner";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../_test-utils/guest-out-of-help";
import { mockGuestSession, mockSession, mockSiteSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { requestSpeechClip } from "./request-speech-clip";
import { getSpeechClipKey } from "./speech-clip-key";

const VOICED = {
  audio: new Uint8Array([1, 2, 3]),
  durationMs: 2400,
  format: "mp3" as const,
  provenance: taskResult(null, {
    model: "google/gemini-3.8-flash-tts",
    promptVersion: "test-voice",
  }).provenance,
};

function uniqueSentence() {
  return `Questa è la frase numero ${randomUUID()}.`;
}

function voiceSucceeds() {
  vi.mocked(generateLanguageAudio).mockResolvedValue({ data: VOICED, error: null });
}

function assistClaims(userId: string) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId }));
}

async function clipOf(text: string, romanization: string) {
  const result = await requestSpeechClip({ language: "he", romanization, text });
  return result.status === "ready" ? result.clip.id : null;
}

describe(requestSpeechClip, () => {
  beforeEach(() => {
    storeBlobUploads();
  });

  it("requires a session", async () => {
    mockSession(null);

    await expect(requestSpeechClip({ language: "it", text: "Ciao" })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("refuses a language without a voice and empty text, before any model call", async () => {
    await signInLearner();

    await expect(requestSpeechClip({ language: "xx", text: "Ciao" })).resolves.toStrictEqual({
      status: "invalid",
    });

    await expect(requestSpeechClip({ language: "it", text: "   " })).resolves.toStrictEqual({
      status: "invalid",
    });

    await expect(
      requestSpeechClip({ language: "it", text: "a".repeat(601) }),
    ).resolves.toStrictEqual({ status: "invalid" });

    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("plays a stored clip for a guest without a model call or a claim", async () => {
    const guest = await userFixture();
    const text = uniqueSentence();

    const stored = await mediaAssetFixture({
      durationMs: 1800,
      kind: "audio",
      language: "it",
      reuseKey: getSpeechClipKey({ language: "it", text }),
      url: "https://blob.test/stored.mp3",
    });

    mockGuestSession(guest.id);

    await expect(
      requestSpeechClip({ language: "it", text: `  ${text.replace(" è ", "   è ")}` }),
    ).resolves.toStrictEqual({
      clip: {
        checking: false,
        durationMs: 1800,
        id: stored.id,
        language: "it",
        url: "https://blob.test/stored.mp3",
      },
      status: "ready",
    });

    expect(generateLanguageAudio).not.toHaveBeenCalled();
    await expect(assistClaims(guest.id)).resolves.toBe(0);
  });

  it("keeps a clip for each way of saying a spelling a lesson marked, and one for any other text", async () => {
    await signInLearner();
    voiceSucceeds();
    const tile = randomUUID();
    const marked = `מה ${tile}?`;

    const [organization, lesson] = await Promise.all([
      organizationFixture(),
      libraryLessonFixture({ targetLanguage: "he" }),
    ]);

    const word = await db
      .insert(tables.words)
      .values({
        organizationId: organization.id,
        readingKey: "latin:ma shlomekh?",
        romanization: "ma shlomekh?",
        targetLanguage: "he",
        word: marked,
      })
      .returning()
      .then(foundRow);

    await db
      .insert(tables.lessonWords)
      .values({
        lessonId: lesson.id,
        model: "test",
        position: 0,
        promptVersion: "test",
        runId: "test",
        translation: "How are you?",
        wordId: word.id,
      });

    const line = `שלום, ${marked}`;
    const toWoman = await clipOf(line, "shalom, ma shlomekh?");
    const toMan = await clipOf(line, "shalom, ma shlomkha?");

    expect(toWoman).not.toBeNull();
    expect(toMan).not.toBe(toWoman);
    await expect(clipOf(line, "Shalom ma shlomekh")).resolves.toBe(toWoman);

    expect(generateLanguageAudio).toHaveBeenLastCalledWith(
      expect.objectContaining({ reading: { romanization: "shalom, ma shlomkha?" }, text: line }),
    );

    const tileToWoman = await clipOf(tile, "shlomekh");

    await expect(clipOf(tile, "shlomkha")).resolves.not.toBe(tileToWoman);

    const plain = `שלום ${randomUUID()}.`;
    const first = await clipOf(plain, "shalom");

    await expect(clipOf(plain, "shalóm")).resolves.toBe(first);
  });

  it("voices a new clip once, in its language, and shares it after that", async () => {
    const learner = await signInLearner();
    const text = uniqueSentence();
    voiceSucceeds();

    const first = await requestSpeechClip({ language: "it", text });
    const again = await requestSpeechClip({ language: "it", text });

    expect(first).toStrictEqual({
      clip: {
        checking: false,
        durationMs: 2400,
        id: expect.any(String),
        language: "it",
        url: expect.any(String),
      },
      status: "ready",
    });

    expect(again).toStrictEqual(first);

    expect(generateLanguageAudio).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "shared", distinctId: learner.id, traceId: expect.any(String) },
      checkEnding: false,
      language: "it",
      text,
    });

    expect(put).toHaveBeenCalledExactlyOnceWith("library/audio/it.mp3", expect.any(Buffer), {
      access: "public",
      addRandomSuffix: true,
    });

    await expect(
      db.query.mediaAssets
        .findFirst({ where: { reuseKey: getSpeechClipKey({ language: "it", text }) } })
        .then(foundRow),
    ).resolves.toMatchObject({
      durationMs: 2400,
      kind: "audio",
      language: "it",
      mimeType: "audio/mpeg",
      model: "google/gemini-3.8-flash-tts",
      prompt: text,
      promptVersion: "test-voice",
      runId: VOICED.provenance.runId,
      visibility: "public",
    });

    await expect(assistClaims(learner.id)).resolves.toBe(1);
  });

  it("plays a new open phrase at once and owes the learner its ending check", async () => {
    const learner = await signInLearner();
    const text = `Vivo in ${randomUUID()}`;
    voiceSucceeds();

    const result = await requestSpeechClip({ language: "it", text });

    expect(result).toMatchObject({ clip: { checking: true }, status: "ready" });

    expect(generateLanguageAudio).toHaveBeenCalledWith(
      expect.objectContaining({ checkEnding: false, text }),
    );

    const clip = foundRow(
      await db.query.mediaAssets.findFirst({
        where: { reuseKey: getSpeechClipKey({ language: "it", text }) },
      }),
    );

    expect(clip.checkOwedAt).toBeInstanceOf(Date);

    await expect(
      db.query.followUps.findMany({
        columns: { input: true, key: true },
        where: { userId: learner.id },
      }),
    ).resolves.toStrictEqual([{ input: { assetId: clip.id }, key: clip.id }]);

    await requestSpeechClip({ language: "it", text });
    const other = await signInLearner();
    await requestSpeechClip({ language: "it", text });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, other.id))).resolves.toBe(
      0,
    );

    await expect(
      db.$count(tables.followUps, eq(tables.followUps.userId, learner.id)),
    ).resolves.toBe(1);
  });

  it("owes the check on the money of the company that paid for the clip", async () => {
    const { organizationId } = await payingCompany();
    const { user } = await companyLearner({ lessonIds: [], organizationId });
    mockSiteSession({ organizationId, userId: user.id });
    voiceSucceeds();

    await requestSpeechClip({ language: "it", text: `Vivo in ${randomUUID()}` });

    const hold = foundRow(await db.query.brandHolds.findFirst({ where: { organizationId } }));

    await expect(
      db.query.followUps.findFirst({ where: { kind: "checkSpeechClip", userId: user.id } }),
    ).resolves.toMatchObject({ input: { holdId: hold.id } });
  });

  it("owes no check for a sentence, which ends where its text does", async () => {
    const learner = await signInLearner();
    voiceSucceeds();

    await expect(
      requestSpeechClip({ language: "it", text: uniqueSentence() }),
    ).resolves.toMatchObject({ clip: { checking: false } });

    await expect(
      db.$count(tables.followUps, eq(tables.followUps.userId, learner.id)),
    ).resolves.toBe(0);
  });

  it("stops saying a clip is being checked once its checks keep failing", async () => {
    const guest = await userFixture();
    const text = `Vivo in ${randomUUID()}`;

    await mediaAssetFixture({
      checkFailures: 3,
      checkOwedAt: new Date(),
      kind: "audio",
      language: "it",
      reuseKey: getSpeechClipKey({ language: "it", text }),
    });

    mockGuestSession(guest.id);

    await expect(requestSpeechClip({ language: "it", text })).resolves.toMatchObject({
      clip: { checking: false },
    });
  });

  it("keeps a learner's own words in a private clip of theirs alone", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    const learner = await signInLearner();
    const text = uniqueSentence();
    voiceSucceeds();

    const own = await requestSpeechClip({ language: "it", personal: true, text });

    expect(own.status).toBe("ready");

    expect(put).toHaveBeenCalledExactlyOnceWith(`audio/${learner.id}/it.mp3`, expect.any(Buffer), {
      access: "private",
      addRandomSuffix: true,
      storeId: "store_private",
    });

    await expect(
      db.query.mediaAssets
        .findFirst({
          where: { reuseKey: getSpeechClipKey({ language: "it", ownerId: learner.id, text }) },
        })
        .then(foundRow),
    ).resolves.toMatchObject({ ownerId: learner.id, prompt: text, visibility: "private" });

    expect(generateLanguageAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: {
          contentScope: "personal",
          distinctId: learner.id,
          traceId: expect.any(String),
        },
      }),
    );

    const shared = await requestSpeechClip({ language: "it", text });
    const other = await signInLearner();
    const theirs = await requestSpeechClip({ language: "it", personal: true, text });

    expect(shared).not.toStrictEqual(own);
    expect(theirs).not.toStrictEqual(own);

    expect(put).toHaveBeenLastCalledWith(`audio/${other.id}/it.mp3`, expect.any(Buffer), {
      access: "private",
      addRandomSuffix: true,
      storeId: "store_private",
    });
  });

  it("never stores a learner's own words in the public store when the private one is missing", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");
    const learner = await signInLearner();
    const text = uniqueSentence();
    voiceSucceeds();

    await expect(
      requestSpeechClip({ language: "it", personal: true, text }),
    ).resolves.toStrictEqual({ error: expect.any(Error), status: "failed" });

    expect(put).not.toHaveBeenCalled();

    await expect(
      db.$count(
        tables.mediaAssets,
        eq(
          tables.mediaAssets.reuseKey,
          getSpeechClipKey({ language: "it", ownerId: learner.id, text }),
        ),
      ),
    ).resolves.toBe(0);
  });

  it("ends concurrent requests for the same new words with one clip and one model call", async () => {
    const learner = await signInLearner();
    const text = uniqueSentence();
    voiceSucceeds();

    const results = await Promise.all([
      requestSpeechClip({ language: "it", text }),
      requestSpeechClip({ language: "it", text }),
    ]);

    expect(results[0]).toStrictEqual(results[1]);
    expect(generateLanguageAudio).toHaveBeenCalledOnce();

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId: learner.id }),
      ),
    ).resolves.toBe(1);

    await expect(
      db.$count(
        tables.mediaAssets,
        eq(tables.mediaAssets.reuseKey, getSpeechClipKey({ language: "it", text })),
      ),
    ).resolves.toBe(1);
  });

  it("returns the clip another server saved first instead of a second copy", async () => {
    await signInLearner();
    const text = uniqueSentence();
    const reuseKey = getSpeechClipKey({ language: "it", text });

    vi.mocked(generateLanguageAudio).mockImplementationOnce(async () => {
      await mediaAssetFixture({
        kind: "audio",
        language: "it",
        reuseKey,
        url: "https://blob.test/winner.mp3",
      });

      return { data: VOICED, error: null };
    });

    await expect(requestSpeechClip({ language: "it", text })).resolves.toMatchObject({
      clip: { url: "https://blob.test/winner.mp3" },
      status: "ready",
    });

    await expect(
      db.$count(tables.mediaAssets, eq(tables.mediaAssets.reuseKey, reuseKey)),
    ).resolves.toBe(1);
  });

  it("asks a guest who used today's help to sign up before voicing a new clip", async () => {
    await useGuestOutOfHelp();

    await expect(
      requestSpeechClip({ language: "it", text: uniqueSentence() }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("returns the assist when every voice fails and counts a successful retry", async () => {
    const learner = await signInLearner();
    const text = uniqueSentence();

    vi.mocked(generateLanguageAudio).mockResolvedValueOnce({
      data: null,
      error: new Error("All TTS providers failed"),
    });

    await expect(requestSpeechClip({ language: "it", text })).resolves.toStrictEqual({
      error: expect.objectContaining({ message: "All TTS providers failed" }),
      status: "failed",
    });

    await expect(
      db.$count(
        tables.mediaAssets,
        eq(tables.mediaAssets.reuseKey, getSpeechClipKey({ language: "it", text })),
      ),
    ).resolves.toBe(0);

    voiceSucceeds();

    await expect(requestSpeechClip({ language: "it", text })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, userId: learner.id }),
      ),
    ).resolves.toBe(1);
  });

  it("gives back the error of a clip no voice could say, without the learner's words", async () => {
    await signInLearner();
    const text = uniqueSentence();

    vi.mocked(generateLanguageAudio).mockResolvedValueOnce({
      data: null,
      error: Object.assign(new Error(`Bad Request: ${text}`), {
        name: "AI_APICallError",
        requestBodyValues: { input: text },
        statusCode: 400,
      }),
    });

    const result = await requestSpeechClip({ language: "it", text });
    const error = result.status === "failed" ? result.error : null;

    expect(error?.message).toBe("AI_APICallError (status 400)");
    expect(format(error)).not.toContain(text);
  });
});
