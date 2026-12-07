import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { uploadAudio } from "@zoonk/core/audio/upload-audio";
import { prisma } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { speechClipChecksWorkflow } from "./speech-clip-checks-workflow";

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  del: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/audio/check-clip-ending", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkClipEnding: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/audio/generate-language-audio", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLanguageAudio: vi.fn(),
}));

vi.mock("@zoonk/core/audio/upload-audio", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  uploadAudio: vi.fn(),
}));

const STORED = "https://blob.test/";
const FLASH = "google/gemini-3.8-flash-tts";
const FLASH_LITE = "google/gemini-3.8-flash-lite-tts";
const MAI_VOICE = "microsoft/mai-voice-2.1-flash";

function serveStoredClips() {
  const fetchOther = globalThis.fetch;

  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();

    return url.startsWith(STORED)
      ? Promise.resolve(new Response(new TextEncoder().encode(url)))
      : fetchOther(input, init);
  });
}

/** Hears an addition in every file whose URL holds one of `added`. */
function hearAdditionsIn(...added: string[]) {
  vi.mocked(checkClipEnding).mockImplementation(async ({ audio }) => {
    const url = new TextDecoder().decode(audio);

    return {
      data: { added: added.some((part) => url.includes(part)) ? "speech" : "none", heard: "" },
    } as never;
  });
}

/** Each new voicing comes from the next model in `models`, stored under that model's name. */
function voiceWith(...models: string[]) {
  const queue = [...models];

  vi.mocked(generateLanguageAudio).mockImplementation(async () => {
    const model = queue.shift() ?? MAI_VOICE;

    return {
      data: {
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
      error: null,
    } as never;
  });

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
  return prisma.mediaAsset.findUniqueOrThrow({ where: { id } });
}

describe("checking a clip a learner waited on", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    serveStoredClips();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a clip that ends where its text does, and it owes no check anymore", async () => {
    const clip = await owedClip();
    hearAdditionsIn();

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 1, replaced: 0 });
    expect(generateLanguageAudio).not.toHaveBeenCalled();
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkOwedAt: null, url: clip.url });
  });

  it("shows a new voicing only once it passes its own check, deleting one that failed", async () => {
    const clip = await owedClip();
    hearAdditionsIn("original", FLASH_LITE.replaceAll("/", "-"));
    voiceWith(FLASH_LITE, MAI_VOICE);

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 1 });

    expect(vi.mocked(generateLanguageAudio).mock.calls.map(([input]) => input)).toStrictEqual([
      expect.objectContaining({ checkEnding: false, skipModels: [FLASH], text: "vivo in" }),
      expect.objectContaining({ checkEnding: false, skipModels: [FLASH, FLASH_LITE] }),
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
    voiceWith(FLASH_LITE, MAI_VOICE);

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 1, passed: 0, replaced: 0 });
    expect(del).toHaveBeenCalledTimes(2);
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkOwedAt: null, url: clip.url });
  });

  it("deletes a new voicing whose clip was deleted while it was made", async () => {
    const clip = await owedClip();
    hearAdditionsIn("original");
    voiceWith(MAI_VOICE);

    vi.mocked(uploadAudio).mockImplementation(async () => {
      await prisma.mediaAsset.delete({ where: { id: clip.id } });
      return { data: `${STORED}${randomUUID()}-late.mp3`, error: null };
    });

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(del).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("late"));
  });

  it("deletes a new voicing whose own check ran out of retries, and records the failed check", async () => {
    const clip = await owedClip();
    voiceWith(MAI_VOICE);

    vi.mocked(checkClipEnding).mockImplementation(async ({ audio }) => {
      if (new TextDecoder().decode(audio).includes("mai-voice")) {
        throw new Error("Gateway unavailable");
      }

      return { data: { added: "speech", heard: "" } } as never;
    });

    const run = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });
    expect(del).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("mai-voice"));
    await expect(storedClip(clip.id)).resolves.toMatchObject({ checkFailures: 1, url: clip.url });
  });

  it("records a check that failed after its retries, and checks the clip again in a later run", async () => {
    const clip = await owedClip();
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gateway unavailable"));

    const failed = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(failed.returnValue).resolves.toStrictEqual({ kept: 0, passed: 0, replaced: 0 });

    await expect(storedClip(clip.id)).resolves.toMatchObject({
      checkFailures: 1,
      checkOwedAt: expect.any(Date),
    });

    hearAdditionsIn();
    const later = await start(speechClipChecksWorkflow, [{ assetIds: [clip.id] }]);

    await expect(later.returnValue).resolves.toStrictEqual({ kept: 0, passed: 1, replaced: 0 });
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
