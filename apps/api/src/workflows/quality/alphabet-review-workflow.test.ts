import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import {
  type AlphabetLessonContent,
  fixAlphabetLesson,
  generateAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import {
  publishAlphabetLesson,
  writeAlphabetLesson,
} from "@zoonk/core/library/language/alphabet/write-alphabet-lesson";
import { asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { safeAsync } from "@zoonk/utils/error";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { taskResult } from "../_test-utils/recorded-outputs";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { writeAlphabetLesson as runAlphabetWrite } from "../language/alphabet-lesson";
import * as initialSteps from "../language/steps/alphabet-lesson-steps";
import { alphabetReviewWorkflow } from "./alphabet-review-workflow";
import * as reviewSteps from "./steps/alphabet-review-steps";

const CYRILLIC: AlphabetLessonContent = {
  canDo: "Leia e pronuncie в, х, о e к.",
  description: "Suas primeiras letras russas.",
  intro: [{ text: "Leia da esquerda para a direita.", title: "Direção" }],
  letters: [
    ["в", "v", "ва", "Como o v de “vida”; ouça ва (va)."],
    ["х", "kh", "ха", "Mais atrás que o h de “hora”; ouça ха (kha)."],
    ["о", "o", "о", "Como o ô de “avô”."],
    ["к", "k", "ка", "Como o c de “casa”; ouça ка (ka)."],
  ].map(([symbol = "", readingAid = "", audioText = "", pronunciation = ""]) => ({
    audioText,
    forms: [],
    ipa: "/x/",
    pronunciation,
    readingAid,
    symbol,
  })),
  script: "Cirílico",
  summary: ["Leia uma letra por vez."],
  title: "Primeiras letras russas",
};

const SILENT_H = { problem: "The h of “hora” is silent.", screen: 2 } as const;

const X_CARD = 2;

function contentsBesideX(steps: readonly { content: unknown }[]): unknown[] {
  return steps.flatMap((step, position) => (position === X_CARD ? [] : [step.content]));
}

function audioUrlOf(content: unknown): unknown {
  return content && typeof content === "object" && "audioUrl" in content ? content.audioUrl : null;
}

function review(issues: { problem: string; screen: number | null }[]) {
  return taskResult({
    issues: issues.map((issue) => ({ ...issue, fix: "Compare it with the r of “rato”." })),
  });
}

function fixX(changes: Partial<AlphabetLessonContent["letters"][number]>) {
  vi.mocked(fixAlphabetLesson).mockImplementation(async ({ lesson }) =>
    taskResult(
      {
        ...lesson,
        letters: lesson.letters.map((letter) =>
          letter.symbol === "х" ? { ...letter, ...changes } : letter,
        ),
      },
      "openai/gpt-6-luna-fix",
    ),
  );
}

async function publishCyrillic() {
  const user = await userFixture();
  const workflowRunId = randomUUID();

  vi.mocked(generateAlphabetLesson).mockResolvedValueOnce(
    taskResult(CYRILLIC, "openai/gpt-6-luna"),
  );

  const written = await writeAlphabetLesson({
    learnerLanguage: `x${randomUUID().slice(0, 8)}`,
    targetLanguage: "ru",
    workflowRunId,
  });

  if (written.status !== "written") {
    throw new Error(`The alphabet lesson wasn't written: ${written.status}`);
  }

  await publishAlphabetLesson({
    ...written,
    audioUrls: Object.fromEntries(written.clips.map((text) => [text, `https://blob.test/${text}`])),
    userId: user.id,
    workflowRunId,
  });

  return written.lessonId;
}

function readSteps(lessonId: string) {
  return db.query.steps.findMany({
    orderBy: (row) => [asc(row.version), asc(row.position)],
    where: { lessonId },
  });
}

async function expectSetAside(lessonId: string) {
  const [lesson, steps] = await Promise.all([
    db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    readSteps(lessonId),
  ]);

  expect(lesson).toMatchObject({ contentStatus: "failed", setAsideAt: expect.any(Date) });
  expect(steps.every((step) => step.version === 1 && step.retiredAt === null)).toBe(true);
}

describe(alphabetReviewWorkflow, () => {
  beforeEach(() => {
    serveStoredFiles();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      clip: {
        audio: new Uint8Array([1, 2, 3]),
        durationMs: 900,
        format: "mp3",
        provenance: {
          generatedAt: new Date().toISOString(),
          latencyMs: 900,
          model: "google/gemini-3.8-flash-tts",
          promptVersion: "speech-v1",
          provider: "vertex",
          requestedModel: "google/gemini-3.8-flash-tts",
          runId: "speech-run",
          usage: {},
        },
      },
      status: "voiced",
    });

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${randomUUID()}/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${randomUUID()}/${pathname}`,
    }));
  });

  it.each(["lost", "failed", "committed"] as const)(
    "settles a %s first save against the cards that survived",
    async (outcome) => {
      const user = await userFixture();
      const workflowRunId = randomUUID();
      vi.mocked(generateAlphabetLesson).mockResolvedValueOnce(taskResult(CYRILLIC));
      // Simulate the workflow losing a step result after commit or exhausting its save attempts.
      const publish = initialSteps.publishAlphabetLessonStep;

      const save = vi
        .spyOn(initialSteps, "publishAlphabetLessonStep")
        .mockImplementationOnce(async (input) => {
          if (outcome === "failed") {
            throw new Error("Save failed");
          }

          if (outcome === "lost") {
            await db
              .update(tables.lessons)
              .set({ contentRunId: randomUUID() })
              .where(eq(tables.lessons.id, input.lessonId));
          } else {
            await publish(input);
          }

          return publish(input);
        });

      const run = runAlphabetWrite({
        analytics: {},
        learnerLanguage: `x${randomUUID().slice(0, 8)}`,
        targetLanguage: "ru",
        userId: user.id,
        workflowRunId,
      });

      const { error } = await safeAsync(() => run);

      expect(error?.message).toBe(outcome === "failed" ? "Save failed" : undefined);

      const urls = Object.values(save.mock.calls[0]?.[0].audioUrls ?? {});

      expect(urls).toHaveLength(4);

      expect(new Set(vi.mocked(del).mock.calls.flat())).toStrictEqual(
        new Set(outcome === "committed" ? [] : urls),
      );
    },
  );

  it.each(["lost", "failed", "committed"] as const)(
    "settles a %s review save without deleting saved clips",
    async (outcome) => {
      const lessonId = await publishCyrillic();

      vi.mocked(checkLessonQuality)
        .mockResolvedValueOnce(review([SILENT_H]))
        .mockResolvedValue(review([]));

      fixX({ audioText: "хо", pronunciation: "Como o r de “rato”, mais áspero; ouça хо (kho)." });
      const publish = reviewSteps.publishAlphabetFixStep;

      const save = vi
        .spyOn(reviewSteps, "publishAlphabetFixStep")
        .mockImplementationOnce(async (input) => {
          if (outcome === "failed") {
            throw new Error("Save failed");
          }

          await publish(
            outcome === "lost"
              ? { ...input, audioUrls: { хо: "https://blob.test/winner" } }
              : input,
          );

          if (outcome === "committed") {
            await db
              .update(tables.steps)
              .set({ retiredAt: new Date() })
              .where(matching.steps({ lessonId, version: 2 }));

            throw new Error("Result lost");
          }

          return publish(input);
        });

      const run = alphabetReviewWorkflow({ lessonId, version: 1 });
      const { data, error } = await safeAsync(() => run);
      const results = { committed: "Result lost", failed: "Save failed", lost: "replaced" };

      expect(error?.message ?? data).toBe(results[outcome]);

      const urls = Object.values(save.mock.calls[0]?.[0].audioUrls ?? {});

      expect(urls).toHaveLength(1);
      expect(vi.mocked(del).mock.calls.flat()).toStrictEqual(outcome === "committed" ? [] : urls);
    },
  );

  it("keeps a published lesson whose review finds nothing wrong", async () => {
    const lessonId = await publishCyrillic();

    vi.mocked(checkLessonQuality).mockResolvedValue(review([]));

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("passed");

    await expect(
      db.query.lessonQualityDecisions.findMany({ where: { lessonId, phase: "firstReview" } }),
    ).resolves.toMatchObject([{ outcome: "passed", reviewerRunId: expect.any(String) }]);

    expect(checkLessonQuality).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        alphabet: true,
        courseTitle: "Russian",
        serviceTier: "flex",
        writerModel: "openai/gpt-6-luna",
      }),
    );

    expect(fixAlphabetLesson).not.toHaveBeenCalled();

    const steps = await readSteps(lessonId);

    expect(steps.every((step) => step.version === 1 && step.retiredAt === null)).toBe(true);
  });

  it("leaves a lesson whose reviewed version was replaced", async () => {
    const lessonId = await publishCyrillic();

    await expect(alphabetReviewWorkflow({ lessonId, version: 2 })).resolves.toBe("replaced");
    expect(checkLessonQuality).not.toHaveBeenCalled();
  });

  it("sets aside a fixed candidate that fails its second review before voicing", async () => {
    const lessonId = await publishCyrillic();
    vi.mocked(checkLessonQuality).mockResolvedValue(review([SILENT_H]));
    fixX({ audioText: "хо", pronunciation: "Como o r de rato; ouça хо (kho)." });

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("setAside");
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
    expect(voiceClipWithModel).not.toHaveBeenCalled();
  });

  it("publishes a fix of the flagged letter as the lesson's next version, re-voicing only its new audio", async () => {
    const lessonId = await publishCyrillic();
    const published = await readSteps(lessonId);

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([SILENT_H]))
      .mockResolvedValue(review([]));

    fixX({ audioText: "хо", pronunciation: "Como o r de “rato”, mais áspero; ouça хо (kho)." });

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("republished");

    expect(fixAlphabetLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        problems: [
          {
            problem: "The h of “hora” is silent. Fix: Compare it with the r of “rato”.",
            screen: 2,
            source: "review",
          },
        ],
        serviceTier: "flex",
        targetLanguage: "ru",
      }),
    );

    expect(vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.text)).toStrictEqual([
      "хо",
    ]);

    const [lesson, steps] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
      readSteps(lessonId),
    ]);

    const current = steps.filter((step) => step.retiredAt === null);

    expect(lesson.contentStatus).toBe("completed");
    expect(steps.filter((step) => step.version === 1).every((step) => step.retiredAt)).toBe(true);
    expect(current.map((step) => step.version)).toStrictEqual(published.map(() => 2));

    expect(current.map((step) => step.model)).toStrictEqual(
      published.map((_, position) =>
        position === X_CARD ? "openai/gpt-6-luna-fix" : "openai/gpt-6-luna",
      ),
    );

    expect(current[X_CARD]?.content).toMatchObject({
      audioText: "хо",
      pronunciation: "Como o r de “rato”, mais áspero; ouça хо (kho).",
    });

    expect(audioUrlOf(current[X_CARD]?.content)).not.toBe(audioUrlOf(published[X_CARD]?.content));
    expect(contentsBesideX(current)).toStrictEqual(contentsBesideX(published));
  });

  it("keeps a staff correction approved while the fix was being written, neither replacing nor setting it aside", async () => {
    const lessonId = await publishCyrillic();
    const published = await readSteps(lessonId);
    const card = published[X_CARD];

    if (!card) {
      throw new Error("Expected the х card");
    }

    const corrected = { ...(card.content as object), pronunciation: "Como o r de “rato”." };

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([SILENT_H]))
      .mockResolvedValue(review([]));

    vi.mocked(fixAlphabetLesson).mockImplementation(async ({ lesson }) => {
      await db.update(tables.steps).set({ content: corrected }).where(eq(tables.steps.id, card.id));
      return taskResult(lesson, "openai/gpt-6-luna");
    });

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("replaced");

    const [lesson, steps] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
      readSteps(lessonId),
    ]);

    expect(lesson).toMatchObject({ contentStatus: "completed", setAsideAt: null });
    expect(steps.every((step) => step.version === 1 && step.retiredAt === null)).toBe(true);
    expect(steps[X_CARD]?.content).toStrictEqual(corrected);
  });

  it("publishes a fix of the whole lesson's words and keeps every letter card", async () => {
    const lessonId = await publishCyrillic();
    const published = await readSteps(lessonId);

    const words = {
      canDo: "Leia e pronuncie в, х, о e к sozinhas.",
      title: "Quatro letras russas",
    };

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(
        review([{ problem: "The title promises more letters.", screen: null }]),
      )
      .mockResolvedValue(review([]));

    vi.mocked(fixAlphabetLesson).mockImplementation(async ({ lesson }) =>
      taskResult({ ...lesson, ...words }),
    );

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("republished");
    expect(voiceClipWithModel).not.toHaveBeenCalled();

    const [lesson, steps] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
      readSteps(lessonId),
    ]);

    const current = steps.filter((step) => step.retiredAt === null);

    expect(lesson).toMatchObject({ ...words, description: CYRILLIC.description });
    expect(current.map((step) => step.version)).toStrictEqual(published.map(() => 2));

    expect(current.map((step) => step.content)).toStrictEqual(
      published.map((step) => step.content),
    );
  });

  it("takes a wrong lesson out of play when its fix leaves the flagged letter as it was", async () => {
    const lessonId = await publishCyrillic();

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([SILENT_H]))
      .mockResolvedValue(review([]));

    vi.mocked(fixAlphabetLesson).mockImplementation(async ({ lesson }) =>
      taskResult(lesson, "openai/gpt-6-luna"),
    );

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("setAside");

    expect(voiceClipWithModel).not.toHaveBeenCalled();

    await expectSetAside(lessonId);
  });

  it("takes a wrong lesson out of play when its fix can't be voiced", async () => {
    const lessonId = await publishCyrillic();

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([SILENT_H]))
      .mockResolvedValue(review([]));

    fixX({ audioText: "хо", pronunciation: "Como o r de “rato”, mais áspero; ouça хо (kho)." });

    vi.mocked(voiceClipWithModel).mockResolvedValue({ reason: "TTS failed", status: "rejected" });

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).rejects.toThrow();

    await expectSetAside(lessonId);
  });

  it("takes a wrong lesson out of play when its fix fails the lesson's checks", async () => {
    const lessonId = await publishCyrillic();

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([SILENT_H]))
      .mockResolvedValue(review([]));

    fixX({ pronunciation: "Como o r de “rato”; ouça ха (kha).", readingAid: "  " });

    await expect(alphabetReviewWorkflow({ lessonId, version: 1 })).resolves.toBe("setAside");

    expect(voiceClipWithModel).not.toHaveBeenCalled();

    await expectSetAside(lessonId);
  });
});
