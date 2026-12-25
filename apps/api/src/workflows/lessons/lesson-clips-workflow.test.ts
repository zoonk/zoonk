import { put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { lessonClipsWorkflow } from "./lesson-clips-workflow";

const voiced = {
  clip: {
    audio: new Uint8Array([1]),
    durationMs: 2000,
    format: "mp3" as const,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "google/gemini-3.8-flash-tts",
      promptVersion: "test",
      provider: "google",
      requestedModel: "google/gemini-3.8-flash-tts",
      runId: "speech-run",
      usage: {},
    },
  },
  status: "voiced" as const,
};

/** A reply as its writer saved it, owing its clips, with lines no other test voices. */
async function replyOwingClips() {
  const tag = crypto.randomUUID().slice(0, 8);
  const cue = `${tag} Ask for help.`;
  const greeting = `${tag} Buenos días.`;
  const reply = `${tag} Hola.`;
  const question = `${tag} ¿Qué necesita?`;

  const thread = [
    { speaker: "them", text: greeting },
    { speaker: "you", text: reply },
    { speaker: "them", text: question },
  ];

  const lesson = await libraryLessonFixture({ targetLanguage: "es" });

  const step = await libraryStepFixture({
    clipsOwedAt: new Date(Date.now() - 60_000),
    content: { cue, partner: "Pharmacist", thread },
    kind: "reply",
    lessonId: lesson.id,
    position: 0,
  });

  return {
    heard: [question],
    lessonId: lesson.id,
    silent: [cue, greeting, reply],
    stepId: step.id,
  };
}

function findClips(texts: string[]) {
  return db.query.mediaAssets.findMany({
    columns: { ownerId: true, prompt: true },
    where: { reuseKey: { in: texts.map((text) => getSpeechClipKey({ language: "es", text })) } },
  });
}

function findStep(id: string) {
  return db.query.steps
    .findFirst({ columns: { clipFailures: true, clipsOwedAt: true }, where: { id } })
    .then(foundRow);
}

describe(lessonClipsWorkflow, () => {
  beforeEach(() => {
    serveStoredFiles();

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));
  });

  it("voices only the current speaker’s latest line and clears what the screen owes", async () => {
    const { heard, lessonId, silent, stepId } = await replyOwingClips();
    vi.mocked(voiceClipWithModel).mockResolvedValue(voiced);

    await lessonClipsWorkflow({ lessonId });

    const clips = await findClips([...heard, ...silent]);

    expect(new Set(clips.map((clip) => clip.prompt))).toStrictEqual(new Set(heard));
    expect(clips.every((clip) => clip.ownerId === null)).toBe(true);
    await expect(findStep(stepId)).resolves.toStrictEqual({ clipFailures: 0, clipsOwedAt: null });
  });

  it("voices a Serbian line in Latin too, since a Latin reader taps the line as they read it", async () => {
    const tag = crypto.randomUUID().slice(0, 8);
    const lesson = await libraryLessonFixture({ targetLanguage: "sr" });

    await libraryStepFixture({
      clipsOwedAt: new Date(),
      content: {
        cue: "Say hello.",
        partner: "A passerby",
        thread: [{ speaker: "them", text: `Добар дан ${tag}.` }],
      },
      kind: "reply",
      lessonId: lesson.id,
      position: 0,
    });

    vi.mocked(voiceClipWithModel).mockResolvedValue(voiced);

    await lessonClipsWorkflow({ lessonId: lesson.id });

    const keys = [`Добар дан ${tag}.`, `Dobar dan ${tag}.`].map((text) =>
      getSpeechClipKey({ language: "sr", text }),
    );

    await expect(
      db.$count(tables.mediaAssets, matching.mediaAssets({ reuseKey: { in: [...keys] } })),
    ).resolves.toBe(2);
  });

  it("leaves a private lesson's lines for its learner's tap, so none is stored unasked", async () => {
    const { heard, lessonId } = await replyOwingClips();
    const owner = await userFixture();

    await db
      .update(tables.lessons)
      .set({ ownerId: owner.id })
      .where(eq(tables.lessons.id, lessonId));

    vi.mocked(voiceClipWithModel).mockClear();

    await lessonClipsWorkflow({ lessonId });

    expect(voiceClipWithModel).not.toHaveBeenCalled();
    await expect(findClips(heard)).resolves.toStrictEqual([]);
  });

  it("counts a run that leaves a line silent, and stops trying after three", async () => {
    const { lessonId, stepId } = await replyOwingClips();
    vi.mocked(voiceClipWithModel).mockResolvedValue({ reason: "Refused", status: "rejected" });

    await lessonClipsWorkflow({ lessonId });
    await lessonClipsWorkflow({ lessonId });
    await lessonClipsWorkflow({ lessonId });

    await expect(findStep(stepId)).resolves.toStrictEqual({
      clipFailures: 3,
      clipsOwedAt: expect.any(Date),
    });

    vi.mocked(voiceClipWithModel).mockClear();
    await lessonClipsWorkflow({ lessonId });

    expect(voiceClipWithModel).not.toHaveBeenCalled();
  });

  it("leaves the screen owing without counting a run no voice could be reached for", async () => {
    const { lessonId, stepId } = await replyOwingClips();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable",
    });

    await lessonClipsWorkflow({ lessonId });

    await expect(findStep(stepId)).resolves.toStrictEqual({
      clipFailures: 0,
      clipsOwedAt: expect.any(Date),
    });
  });

  it("keeps a screen rewritten during the run owing, so its new lines get voiced", async () => {
    const { lessonId, stepId } = await replyOwingClips();

    vi.mocked(voiceClipWithModel).mockImplementation(async () => {
      await db
        .update(tables.steps)
        .set({ clipsOwedAt: new Date() })
        .where(eq(tables.steps.id, stepId));

      return voiced;
    });

    await lessonClipsWorkflow({ lessonId });

    await expect(findStep(stepId)).resolves.toMatchObject({ clipsOwedAt: expect.any(Date) });
  });
});
