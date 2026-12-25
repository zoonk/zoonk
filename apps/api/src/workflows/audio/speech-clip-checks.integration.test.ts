import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { uploadAudio } from "@zoonk/core/audio/upload-audio";
import { findOwedMediaCheck } from "@zoonk/core/library/media/media-checks";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { STORED, serveStoredFiles } from "../_test-utils/stored-files";
import { speechClipChecksWorkflow } from "./speech-clip-checks-workflow";
import type * as MediaChecks from "@zoonk/core/library/media/media-checks";

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  del: vi.fn(),
}));

vi.mock("@zoonk/core/library/media/media-checks", async (importOriginal) => {
  const original = await importOriginal<typeof MediaChecks>();
  return { ...original, findOwedMediaCheck: vi.fn(original.findOwedMediaCheck) };
});

vi.mock("@zoonk/ai/tasks/audio/check-clip-ending", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkClipEnding: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn(),
}));

vi.mock("@zoonk/core/audio/upload-audio", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  uploadAudio: vi.fn(),
}));

const FLASH = "google/gemini-3.8-flash-tts";
const FLASH_LITE = "google/gemini-3.8-flash-lite-tts";
const MAI_VOICE = "microsoft/mai-voice-2.1-flash";

/** Hears an addition in every file whose URL holds one of `added`. */
function hearAdditionsIn(...added: string[]) {
  vi.mocked(checkClipEnding).mockImplementation(async ({ audio }) => {
    const url = new TextDecoder().decode(audio);

    return {
      data: { added: added.some((part) => url.includes(part)) ? "speech" : "none", heard: "" },
    } as never;
  });
}

/** Each voicing is stored under the name of the model that made it. */
function voiceWithEachModel() {
  vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) => ({
    clip: {
      audio: new TextEncoder().encode(model),
      durationMs: 900,
      format: "mp3",
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model,
        promptVersion: "test",
        provider: "test",
        requestedModel: model,
        runId: randomUUID(),
        usage: {},
      },
    },
    status: "voiced",
  }));

  vi.mocked(uploadAudio).mockImplementation(async ({ audio }) => ({
    data: `${STORED}${randomUUID()}-${new TextDecoder().decode(audio).replaceAll("/", "-")}.mp3`,
    error: null,
  }));
}

function owedClip() {
  return mediaAssetFixture({
    checkOwedAt: new Date(),
    kind: "audio",
    language: "it",
    model: FLASH,
    prompt: "vivo in",
    reuseKey: `audio:it:${randomUUID()}`,
    url: `${STORED}${randomUUID()}-original.mp3`,
  });
}

function storedClip(id: string) {
  return db.query.mediaAssets.findFirst({ where: { id } }).then(foundRow);
}

describe("checking a clip a learner waited on", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    serveStoredFiles();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a clip that ends where its text does, and it owes no check anymore", async () => {
    const clip = await owedClip();
    hearAdditionsIn();

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 1, replaced: 0 });
    expect(voiceClipWithModel).not.toHaveBeenCalled();
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkOwedAt: null, url: clip.url });
  });

  it("shows a new voicing only once it passes its own check, deleting one that failed", async () => {
    const clip = await owedClip();
    hearAdditionsIn("original", FLASH_LITE.replaceAll("/", "-"));
    voiceWithEachModel();

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 1 });

    expect(vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input)).toStrictEqual([
      expect.objectContaining({ model: FLASH_LITE, text: "vivo in" }),
      expect.objectContaining({ model: MAI_VOICE, text: "vivo in" }),
    ]);

    expect(del).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("flash-lite"));

    await expect(storedClip(clip.id)).resolves.toMatchObject({
      checkOwedAt: null,
      model: MAI_VOICE,
      url: expect.stringContaining("mai-voice"),
    });
  });

  it("keeps the clip it has when every new voicing adds to it too, and stops checking it", async () => {
    const clip = await owedClip();
    hearAdditionsIn("original", "flash-lite", "mai-voice");
    voiceWithEachModel();

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 1, passed: 0, replaced: 0 });
    expect(del).toHaveBeenCalledTimes(2);
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkOwedAt: null, url: clip.url });
  });

  it("deletes a new voicing whose clip was deleted while it was made", async () => {
    const clip = await owedClip();
    hearAdditionsIn("original");
    voiceWithEachModel();

    vi.mocked(uploadAudio).mockImplementation(async () => {
      await db.delete(tables.mediaAssets).where(eq(tables.mediaAssets.id, clip.id));
      return { data: `${STORED}${randomUUID()}-late.mp3`, error: null };
    });

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(del).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("late"));
  });

  it("deletes a new voicing whose own check ran out of retries, and records the failed check", async () => {
    const clip = await owedClip();
    voiceWithEachModel();

    vi.mocked(checkClipEnding).mockImplementation(async ({ audio }) => {
      if (!new TextDecoder().decode(audio).includes("original")) {
        throw new Error("Gateway unavailable");
      }

      return { data: { added: "speech", heard: "" } } as never;
    });

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(voiceClipWithModel).toHaveBeenCalledOnce();
    expect(del).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("flash-lite"));
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkFailures: 1, url: clip.url });
  });

  it("records a check that failed after its retries, and checks the clip again in a later run", async () => {
    const sent = recordFailureReports();
    const clip = await owedClip();
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gateway unavailable"));

    const failed = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(failed.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(sent).toStrictEqual([]);

    await expect(storedClip(clip.id)).resolves.toMatchObject({
      checkFailures: 1,
      checkOwedAt: expect.any(Date),
    });

    hearAdditionsIn();
    const later = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(later.returnValue).resolves.toStrictEqual({ kept: 0, passed: 1, replaced: 0 });
  });

  it("reports a check that couldn't read what the clip owes, which no failure count records", async () => {
    const sent = recordFailureReports();
    const clip = await owedClip();
    const failure = new Error("Database unavailable");
    vi.mocked(findOwedMediaCheck).mockRejectedValue(failure);

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(checkClipEnding).not.toHaveBeenCalled();

    expect(sent).toMatchObject([
      {
        error: { message: expect.stringContaining(failure.message) },
        key: "speechClipChecks",
        operation: "Workflow branch failed",
      },
    ]);
  });

  it("checks no clip that owes no check or whose checks kept failing", async () => {
    const [checked, failing] = await Promise.all([
      mediaAssetFixture({ checkOwedAt: null, kind: "audio", language: "it", prompt: "vivo in" }),
      mediaAssetFixture({
        checkFailures: 3,
        checkOwedAt: new Date(),
        kind: "audio",
        language: "it",
        prompt: "vivo in",
      }),
    ]);

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [checked.id, failing.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(checkClipEnding).not.toHaveBeenCalled();
  });
});
