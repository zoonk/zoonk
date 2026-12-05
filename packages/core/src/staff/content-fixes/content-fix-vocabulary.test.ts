import { setTimeout as sleep } from "node:timers/promises";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  languageLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import {
  approve,
  optionsFor,
  proposeFix,
  revertFix,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { SPEECH_PROVENANCE, mockVoice } from "./_test-utils/mock-fix-voice";
import { clipMediaKey, readContentFixMedia } from "./media-schema";
import { listPendingFixMedia, recordFixClip, recordFixMedia } from "./prepare-content-fix-media";
import { proposeContentFix } from "./propose-content-fix";
import { updateLessonsShowing } from "./update-lessons-showing";

async function pendingClip(fixId: string) {
  const pending = await listPendingFixMedia(fixId);
  const need = pending.find((entry) => entry.kind === "clip");

  if (!need) {
    throw new Error("Expected a pending clip");
  }

  return need;
}

async function voiceContentFix({ fixId }: { fixId: string }) {
  await recordFixClip({ fixId, need: await pendingClip(fixId) });
}

/** Proposes a fix, records its clip as the API workflow would, and approves it, which applies it. */
async function proposeVoiceAndApprove(input: unknown) {
  await signInProposer();
  const fix = await proposeFix(input);

  mockVoice();
  await voiceContentFix({ fixId: fix.id });

  const { key } = await signInApprover();
  const decision = await approve({ fixId: fix.id, key });

  expect(decision).toMatchObject({ fix: { status: "applied" } });

  return { decision, fix };
}

/** Holds a lesson past an approval's 5 s transaction limit, so an approval that waits for it fails. */
async function whileLessonHeld<Result>(lessonId: string, run: () => Promise<Result>) {
  const released = Promise.withResolvers<null>();
  const taken = Promise.withResolvers<null>();

  const holding = prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR UPDATE`;
      taken.resolve(null);
      await released.promise;
    },
    { timeout: 15_000 },
  );

  await taken.promise;
  const running = run();
  await Promise.race([running, sleep(6000)]);
  released.resolve(null);

  const [result] = await Promise.all([running, holding]);
  return result;
}

/** Every default language lesson's reading tiles show "rent", so a word whose text changes needs its own. */
function uniqueWordText() {
  return `rent${crypto.randomUUID().replaceAll("-", "")}`;
}

function spokenStep(steps: readonly { id: string; kind: string }[]) {
  const step = steps.find((candidate) => candidate.kind === "spokenAnswer");

  if (!step) {
    throw new Error("Expected a spoken screen");
  }

  return step;
}

describe("word and sentence fixes", () => {
  it("voices a word's new text before approval, then writes the text and its clip together", async () => {
    const { lesson, word } = await languageLessonFixture({ wordText: uniqueWordText() });
    const proposer = await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", set: { word: " rental " } }],
      reason: "The lesson teaches the noun for a rented place.",
    });

    expect(fix).toMatchObject({
      changes: [
        {
          fields: [{ after: "rental", before: word.word, field: "word" }],
          id: word.id,
          model: "Word",
          op: "set",
        },
      ],
      media: [{ need: { kind: "clip", text: "rental" }, result: null }],
      mediaOwed: true,
      unit: "word",
    });

    expect(fix.effects).toStrictEqual(
      expect.arrayContaining([
        { id: word.id, kind: "voiceOwed", model: "Word" },
        { kind: "lessonsUpdated", lessonIds: expect.arrayContaining([lesson.id]) },
        { count: 1, kind: "pronunciationsKept", wordId: word.id },
      ]),
    );

    await expect(listOwed(proposer.id)).resolves.toStrictEqual([
      { input: { fixId: fix.id }, key: fix.id, kind: "prepareContentFixMedia" },
    ]);

    await signInApprover();

    await expect(optionsFor(fix.id)).resolves.toStrictEqual({ status: "changed" });

    mockVoice();
    await voiceContentFix({ fixId: fix.id });

    const voiced = await prisma.contentFix.findUniqueOrThrow({ where: { id: fix.id } });

    expect(voiced).toMatchObject({
      media: [
        {
          need: { kind: "clip", text: "rental" },
          result: { kind: "clip", url: expect.stringContaining("blob.test") },
        },
      ],
      mediaOwedAt: null,
    });

    const { key, user: approver } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioRunId: SPEECH_PROVENANCE.runId,
      audioUrl: expect.stringContaining("blob.test"),
      word: "rental",
    });

    await expect(listOwed(approver.id)).resolves.toStrictEqual([
      { input: { id: word.id, kind: "word" }, key: word.id, kind: "updateLessonsShowing" },
    ]);

    await updateLessonsShowing({ id: word.id, kind: "word" });

    const fixedLesson = await prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } });

    expect(fixedLesson.updatedAt.getTime()).toBeGreaterThan(lesson.updatedAt.getTime());
  });

  it("keeps a fix that couldn't be voiced unapprovable", async () => {
    const { word } = await languageLessonFixture();
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    expect(fix).toMatchObject({ changes: [{ op: "revoice", text: "rent" }], mediaOwed: true });

    const need = await pendingClip(fix.id);
    await recordFixMedia({ fixId: fix.id, key: need.key, result: "failed" });

    await expect(
      prisma.contentFix.findUniqueOrThrow({ where: { id: fix.id } }),
    ).resolves.toMatchObject({ media: [{ result: "failed" }], mediaOwedAt: expect.any(Date) });

    await signInApprover();

    await expect(optionsFor(fix.id)).resolves.toStrictEqual({ status: "changed" });
  });

  it("keeps approval gated until both clips are ready and leaves a completed clip alone on retry", async () => {
    const { word } = await languageLessonFixture();
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    // A lesson handler can owe multiple clips. Until that handler lands, extend a real proposal's media.
    const first = await pendingClip(fix.id);
    const secondClip = { ...first, text: "lease" };
    const second = { ...secondClip, key: clipMediaKey(secondClip) };

    await prisma.contentFix.update({
      data: { media: [first, second].map((need) => ({ need, result: null })) },
      where: { id: fix.id },
    });

    mockVoice();

    await vi.mocked(generateLanguageAudio).withImplementation(
      async ({ text }) =>
        text === second.text
          ? { data: null, error: new Error("The speech provider is unavailable") }
          : {
              data: {
                audio: new Uint8Array([1, 2, 3]),
                durationMs: 900,
                format: "mp3",
                provenance: SPEECH_PROVENANCE,
              },
              error: null,
            },
      async () => {
        const attempt = await Promise.allSettled([
          recordFixClip({ fixId: fix.id, need: second }),
          recordFixClip({ fixId: fix.id, need: first }),
        ]);

        expect(attempt.map(({ status }) => status)).toStrictEqual(["rejected", "fulfilled"]);
      },
    );

    await signInApprover();

    await expect(optionsFor(fix.id)).resolves.toStrictEqual({ status: "changed" });
    await expect(listPendingFixMedia(fix.id)).resolves.toStrictEqual([second]);

    await Promise.all([
      recordFixClip({ fixId: fix.id, need: first }),
      recordFixClip({ fixId: fix.id, need: second }),
    ]);

    const stored = await prisma.contentFix.findUniqueOrThrow({ where: { id: fix.id } });
    const media = readContentFixMedia(stored.media);

    expect(media).toMatchObject([
      { need: first, result: { key: first.key, url: expect.stringContaining("rent") } },
      { need: second, result: { key: second.key, url: expect.stringContaining("lease") } },
    ]);

    expect(stored.mediaOwedAt).toBeNull();
    expect(generateLanguageAudio).toHaveBeenCalledTimes(3);
    await expect(optionsFor(fix.id)).resolves.toMatchObject({ status: "ready" });
  });

  it("re-records a clip without waiting on the lessons that teach the word", async () => {
    const { lesson, word } = await languageLessonFixture({ wordText: uniqueWordText() });
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    mockVoice();
    await voiceContentFix({ fixId: fix.id });

    const { key } = await signInApprover();
    const decision = await whileLessonHeld(lesson.id, () => approve({ fixId: fix.id, key }));

    expect(decision).toMatchObject({ fix: { status: "applied" } });
  });

  it("re-records a clip whose text is right", async () => {
    const { word } = await languageLessonFixture();

    const { decision } = await proposeVoiceAndApprove({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    expect(decision).toMatchObject({ fix: { status: "applied" } });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: expect.stringContaining("blob.test"),
      word: "rent",
    });
  });

  it("puts the original clip back when a re-recording is reverted", async () => {
    const { word } = await languageLessonFixture();

    const original = {
      audioGeneratedAt: new Date("2026-01-01T00:00:00.000Z"),
      audioModel: "old-voice",
      audioPromptVersion: "v1",
      audioRunId: "old-run",
      audioUrl: "https://blob.test/original-rent.mp3",
    };

    await prisma.word.update({ data: original, where: { id: word.id } });

    const { fix } = await proposeVoiceAndApprove({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "The old clip was right." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    expect(revert.fix).toMatchObject({ mediaOwed: false });

    const { key } = await signInApprover();

    await expect(approve({ fixId: revert.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject(
      original,
    );
  });

  it("goes stale when the clip changed after a re-recording was proposed", async () => {
    const { word } = await languageLessonFixture();
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", revoice: true }],
      reason: "The clip says another word.",
    });

    mockVoice();
    await voiceContentFix({ fixId: fix.id });

    await prisma.word.update({
      data: { audioUrl: "https://blob.test/newer-rent.mp3" },
      where: { id: word.id },
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: "https://blob.test/newer-rent.mp3",
    });
  });

  it("puts the original text and its clip back when a text fix is reverted", async () => {
    const { word } = await languageLessonFixture({ wordText: uniqueWordText() });

    const original = {
      audioGeneratedAt: new Date("2026-01-01T00:00:00.000Z"),
      audioModel: "old-voice",
      audioPromptVersion: "v1",
      audioRunId: "old-run",
      audioUrl: "https://blob.test/original-rent.mp3",
    };

    await prisma.word.update({ data: original, where: { id: word.id } });

    const { fix } = await proposeVoiceAndApprove({
      changes: [{ id: word.id, model: "Word", set: { word: "rental" } }],
      reason: "The lesson teaches the noun for a rented place.",
    });

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "The old word was right." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    expect(revert.fix).toMatchObject({ mediaOwed: false });
    expect(revert.fix.effects).not.toContainEqual(expect.objectContaining({ kind: "voiceOwed" }));

    const { key } = await signInApprover();

    await expect(approve({ fixId: revert.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      ...original,
      word: word.word,
    });
  });

  it("goes stale when the clip changed after a text fix was proposed", async () => {
    const { word } = await languageLessonFixture({ wordText: uniqueWordText() });
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", set: { word: "rental" } }],
      reason: "The lesson teaches the noun for a rented place.",
    });

    mockVoice();
    await voiceContentFix({ fixId: fix.id });

    await prisma.word.update({
      data: { audioUrl: "https://blob.test/newer-rent.mp3" },
      where: { id: word.id },
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: "https://blob.test/newer-rent.mp3",
      word: word.word,
    });
  });

  it("goes stale when the clip changed after a text fix's revert was proposed", async () => {
    const { word } = await languageLessonFixture({ wordText: uniqueWordText() });

    const { fix } = await proposeVoiceAndApprove({
      changes: [{ id: word.id, model: "Word", set: { word: "rental" } }],
      reason: "The lesson teaches the noun for a rented place.",
    });

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "The old word was right." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    await prisma.word.update({
      data: { audioUrl: "https://blob.test/newer-rental.mp3" },
      where: { id: word.id },
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: revert.fix.id, key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: "https://blob.test/newer-rental.mp3",
      word: "rental",
    });
  });

  it("keeps a sentence's clip when its new text says what the clip says, and its revert keeps it too", async () => {
    const clip = {
      audioGeneratedAt: new Date("2026-01-01T00:00:00.000Z"),
      audioModel: "old-voice",
      audioPromptVersion: "v1",
      audioRunId: "old-run",
      audioUrl: "https://blob.test/rent-12.mp3",
    };

    const { sentence } = await languageLessonFixture({ sentenceText: "The rent is 12 dollars" });
    await prisma.sentence.update({ data: clip, where: { id: sentence.id } });

    await prisma.clipAudit.create({
      data: {
        added: "none",
        audioUrl: clip.audioUrl,
        claimExpiresAt: new Date(),
        clipId: sentence.id,
        reading: "otherWords",
        unit: "sentence",
      },
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: sentence.id,
          keepClip: true,
          model: "Sentence",
          set: { sentence: "The rent is twelve dollars" },
        },
      ],
      reason: "Spell the number out as the clip says it.",
    });

    expect(fix).toMatchObject({ media: [], mediaOwed: false });
    expect(fix.effects).not.toContainEqual(expect.objectContaining({ kind: "voiceOwed" }));

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      prisma.sentence.findUniqueOrThrow({ where: { id: sentence.id } }),
    ).resolves.toMatchObject({ ...clip, sentence: "The rent is twelve dollars" });

    await expect(prisma.clipAudit.count({ where: { clipId: sentence.id } })).resolves.toBe(0);

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "Put it back." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    expect(revert.fix).toMatchObject({ mediaOwed: false });

    const approver = await signInApprover();

    await expect(approve({ fixId: revert.fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      prisma.sentence.findUniqueOrThrow({ where: { id: sentence.id } }),
    ).resolves.toMatchObject({ ...clip, sentence: "The rent is 12 dollars" });
  });

  it("refuses to keep a clip a sentence doesn't have, or one whose text stays", async () => {
    const { sentence } = await languageLessonFixture();
    await signInProposer();

    const result = await proposeContentFix({
      fixes: [
        {
          changes: [
            {
              id: sentence.id,
              keepClip: true,
              model: "Sentence",
              set: { sentence: "How much is the monthly rent?" },
            },
          ],
        },
      ],
      reason: "Spell the number out.",
    });

    expect(result).toMatchObject({ status: "invalid" });
    expect(result).toHaveProperty("message", expect.stringContaining("has no clip to keep"));

    await prisma.sentence.update({
      data: { audioUrl: "https://blob.test/rent.mp3", romanization: sentence.sentence },
      where: { id: sentence.id },
    });

    const unchanged = await proposeContentFix({
      fixes: [
        {
          changes: [
            { id: sentence.id, keepClip: true, model: "Sentence", set: { romanization: null } },
          ],
        },
      ],
      reason: "Drop a romanization that repeats the sentence.",
    });

    expect(unchanged).toMatchObject({ status: "invalid" });
    expect(unchanged).toHaveProperty("message", expect.stringContaining("keepClip goes with"));
  });

  it("refuses a romanization for text in Latin letters, or one that repeats text in another script", async () => {
    const { sentence, word } = await languageLessonFixture();

    const cyrillic = await wordFixture({
      organizationId: word.organizationId,
      targetLanguage: "sr",
      word: `чај${crypto.randomUUID()}`,
    });

    await signInProposer();

    const result = await proposeContentFix({
      fixes: [
        { changes: [{ id: word.id, model: "Word", set: { romanization: word.word } }] },
        { changes: [{ id: sentence.id, model: "Sentence", set: { romanization: "Kolko je?" } }] },
        { changes: [{ id: cyrillic.id, model: "Word", set: { romanization: cyrillic.word } }] },
      ],
      reason: "Add romanizations.",
    });

    expect(result).toMatchObject({ status: "invalid" });

    const message = "message" in result ? result.message : "";

    expect(message.match(/takes null/gu)).toHaveLength(3);
  });

  it("refuses two changes to one word in a fix, so the pair they leave is checked together", async () => {
    const { word } = await languageLessonFixture();
    const key = crypto.randomUUID();

    const cyrillic = await wordFixture({
      organizationId: word.organizationId,
      targetLanguage: "sr",
      word: `да${key}`,
    });

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [
          { id: cyrillic.id, model: "Word", set: { word: `da${key}` } },
          { id: cyrillic.id, model: "Word", set: { romanization: `da${key}` } },
        ],
        reason: "Typo.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("Each row appears once in a fix"),
      status: "invalid",
    });
  });

  it("refuses new text another row of the language already holds, naming it", async () => {
    const { sentence, word } = await languageLessonFixture();

    const [otherWord, otherSentence] = await Promise.all([
      wordFixture({ organizationId: word.organizationId, targetLanguage: "en", word: "deposit" }),
      prisma.sentence.create({
        data: {
          organizationId: sentence.organizationId,
          sentence: "Is the deposit refundable?",
          targetLanguage: "en",
        },
      }),
    ]);

    await signInProposer();

    const result = await proposeContentFix({
      fixes: [
        { changes: [{ id: word.id, model: "Word", set: { word: "deposit" } }] },
        {
          changes: [
            { id: sentence.id, model: "Sentence", set: { sentence: otherSentence.sentence } },
          ],
        },
      ],
      reason: "Typo.",
    });

    expect(result).toMatchObject({ status: "invalid" });
    expect(result).toHaveProperty("message", expect.stringContaining(`Word ${otherWord.id}`));

    expect(result).toHaveProperty(
      "message",
      expect.stringContaining(`Sentence ${otherSentence.id}`),
    );
  });

  it("keeps a word's text while another lesson's tiles find it by that text, except its case", async () => {
    const text = uniqueWordText();

    const [{ word }] = await Promise.all([
      languageLessonFixture({ wordText: text }),
      languageLessonFixture({ sentenceText: `Is ${text} cheap?` }),
    ]);

    await prisma.word.update({ data: { romanization: text }, where: { id: word.id } });
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: word.id, model: "Word", set: { romanization: null, word: `${text}al` } }],
        reason: "Typo.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("1 lesson finds"),
      status: "invalid",
    });

    await expect(
      proposeFix({
        changes: [{ id: word.id, model: "Word", set: { romanization: null } }],
        reason: "Drop a romanization that repeats the word.",
      }),
    ).resolves.toMatchObject({ mediaOwed: false });

    await expect(
      proposeFix({
        changes: [
          { id: word.id, model: "Word", set: { romanization: null, word: text.toUpperCase() } },
        ],
        reason: "The word is an acronym.",
      }),
    ).resolves.toMatchObject({ mediaOwed: true });
  });

  it("updates the lessons whose reading and fill-in-the-blank tiles show a word", async () => {
    const text = uniqueWordText();
    const shown = `R${text.slice(1)}`;

    const [reading, blank, listening] = await Promise.all([
      languageLessonFixture({ sentenceText: `${shown} is cheap here.` }),
      playableLessonFixture({
        lesson: { language: "pt", targetLanguage: "en" },
        steps: [
          {
            content: { ...playableStepContent.fillBlank, answers: [shown], template: "[BLANK]." },
            kind: "fillBlank",
          },
        ],
      }),
      languageLessonFixture({ sentenceText: `Is ${text} cheap?` }),
    ]);

    await prisma.step.deleteMany({ where: { kind: "reading", lessonId: listening.lesson.id } });

    const word = await wordFixture({
      organizationId: reading.word.organizationId,
      romanization: text,
      targetLanguage: "en",
      word: text,
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", set: { romanization: null } }],
      reason: "Drop a romanization that repeats the word.",
    });

    expect(fix.effects).toStrictEqual([
      { kind: "lessonsUpdated", lessonIds: [reading.lesson.id, blank.lesson.id].toSorted() },
    ]);
  });

  it("applies a word fix without waiting on the other lessons that show the word", async () => {
    const [{ lesson, word }, other] = await Promise.all([
      languageLessonFixture(),
      languageLessonFixture(),
    ]);

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: { lessonId: lesson.id, wordId: word.id },
          model: "LessonWord",
          set: { translation: "o aluguel" },
        },
      ],
      reason: "The lesson teaches the noun with its article.",
    });

    expect(fix.effects).toContainEqual({
      kind: "lessonsUpdated",
      lessonIds: expect.arrayContaining([lesson.id, other.lesson.id]),
    });

    const { key, user } = await signInApprover();
    const decision = await whileLessonHeld(other.lesson.id, () => approve({ fixId: fix.id, key }));

    expect(decision).toMatchObject({ fix: { status: "applied" } });

    await expect(listOwed(user.id)).resolves.toContainEqual({
      input: { id: word.id, kind: "word" },
      key: word.id,
      kind: "updateLessonsShowing",
    });

    await updateLessonsShowing({ id: word.id, kind: "word" });

    const [fixedLesson, otherLesson] = await Promise.all(
      [lesson.id, other.lesson.id].map((id) => prisma.lesson.findUniqueOrThrow({ where: { id } })),
    );

    expect(fixedLesson?.updatedAt.getTime()).toBeGreaterThan(lesson.updatedAt.getTime());
    expect(otherLesson?.updatedAt.getTime()).toBeGreaterThan(other.lesson.updatedAt.getTime());
  });

  it("updates the lessons whose tiles show a word as a distractor in another case", async () => {
    const text = uniqueWordText();
    const shown = `R${text.slice(1)}`;

    const [reading, vocabulary] = await Promise.all([
      languageLessonFixture({ sentenceText: "It is cheap." }),
      languageLessonFixture(),
    ]);

    await Promise.all([
      prisma.lessonSentence.updateMany({
        data: { distractors: [shown] },
        where: { lessonId: reading.lesson.id },
      }),
      prisma.lessonWord.updateMany({
        data: { distractors: [shown] },
        where: { lessonId: vocabulary.lesson.id },
      }),
    ]);

    const word = await wordFixture({
      organizationId: reading.word.organizationId,
      romanization: text,
      targetLanguage: "en",
      word: text,
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: word.id, model: "Word", set: { romanization: null } }],
      reason: "Drop a romanization that repeats the word.",
    });

    expect(fix.effects).toStrictEqual([
      { kind: "lessonsUpdated", lessonIds: [reading.lesson.id, vocabulary.lesson.id].toSorted() },
    ]);
  });

  it("copies a sentence fix to spoken screens and owes word orders again, and its revert puts both back", async () => {
    const { lesson, sentence, steps } = await languageLessonFixture();
    const spoken = spokenStep(steps);
    const fixedText = "How much is the monthly rent?";

    await Promise.all([
      prisma.lessonSentence.update({
        data: { ordersOwedAt: null, otherSentenceOrders: ["the rent How much is?"] },
        where: { lessonId_sentenceId: { lessonId: lesson.id, sentenceId: sentence.id } },
      }),
      prisma.lesson.update({ data: { sentenceOrdersAttempts: 3 }, where: { id: lesson.id } }),
    ]);

    const { decision, fix } = await proposeVoiceAndApprove({
      changes: [{ id: sentence.id, model: "Sentence", set: { sentence: fixedText } }],
      reason: "The lesson is about monthly rent.",
    });

    expect(fix.effects).toStrictEqual(
      expect.arrayContaining([
        { kind: "spokenScreensCopied", stepIds: [spoken.id] },
        { kind: "sentenceOrdersOwed", lessonIds: [lesson.id] },
      ]),
    );

    expect(decision).toMatchObject({ fix: { status: "applied" } });

    const readFixed = () =>
      Promise.all([
        prisma.step.findUniqueOrThrow({ where: { id: spoken.id } }),
        prisma.lessonSentence.findUniqueOrThrow({
          where: { lessonId_sentenceId: { lessonId: lesson.id, sentenceId: sentence.id } },
        }),
        prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
      ]);

    const [step, link, fixedLesson] = await readFixed();

    expect(step.content).toMatchObject({ targetText: fixedText, translation: link.translation });
    expect(link).toMatchObject({ ordersOwedAt: expect.any(Date), otherSentenceOrders: [] });
    expect(fixedLesson.sentenceOrdersAttempts).toBe(0);

    const approver = await prisma.contentFix.findUniqueOrThrow({ where: { id: fix.id } });

    await expect(listOwed(approver.deciderId ?? "")).resolves.toStrictEqual([
      { input: { lessonId: lesson.id }, key: lesson.id, kind: "writeSentenceOrders" },
      {
        input: { id: sentence.id, kind: "sentence" },
        key: sentence.id,
        kind: "updateLessonsShowing",
      },
    ]);

    await prisma.lessonSentence.update({
      data: { ordersOwedAt: null, otherSentenceOrders: ["monthly rent How much is the?"] },
      where: { lessonId_sentenceId: { lessonId: lesson.id, sentenceId: sentence.id } },
    });

    await signInProposer();
    const revert = await revertFix({ fixId: fix.id, reason: "Put it back." });

    if (revert.status !== "proposed") {
      throw new Error(`Expected a revert, got ${revert.status}`);
    }

    const { key } = await signInApprover();

    await expect(approve({ fixId: revert.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const [revertedStep, revertedLink] = await readFixed();

    expect(revertedStep.content).toMatchObject({ targetText: sentence.sentence });
    expect(revertedLink).toMatchObject({ ordersOwedAt: expect.any(Date), otherSentenceOrders: [] });
  });

  it("carries every lesson's row of a word, however many lessons teach it", async () => {
    const { lesson, word } = await languageLessonFixture();

    const others = await Promise.all(
      Array.from({ length: 11 }, () =>
        libraryLessonFixture({ contentStatus: "completed", language: "pt", targetLanguage: "en" }),
      ),
    );

    await prisma.lessonWord.createMany({
      data: others.map((other) => ({
        lessonId: other.id,
        model: "test",
        position: 0,
        promptVersion: "test",
        runId: "test",
        translation: "aluguel",
        wordId: word.id,
      })),
    });

    await prisma.word.update({ data: { romanization: word.word }, where: { id: word.id } });
    await signInProposer();

    const fix = await proposeFix({
      changes: [
        { id: word.id, model: "Word", set: { romanization: null } },
        ...[lesson, ...others].map((shown) => ({
          id: { lessonId: shown.id, wordId: word.id },
          model: "LessonWord",
          set: { translation: "o aluguel" },
        })),
      ],
      reason: "Every lesson teaches the noun with its article.",
    });

    expect(fix.changes).toHaveLength(13);
  });

  it("flags a lesson word's distractors that are the lesson's translations and still reverts them", async () => {
    const { lesson, word } = await languageLessonFixture();
    const id = { lessonId: lesson.id, wordId: word.id };

    await prisma.lessonWord.update({
      data: { distractors: ["aluguel"] },
      where: { lessonId_wordId: id },
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id,
          model: "LessonWord",
          set: { distractors: ["deposit", "renda"], translation: "renda" },
        },
      ],
      reason: "Clearer options.",
    });

    expect(fix.effects).toContainEqual({
      kind: "distractorsLikeTranslations",
      texts: ["renda"],
      wordId: word.id,
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const inverse = await revertFix({ fixId: fix.id, reason: "Put the options back." });

    if (inverse.status !== "proposed") {
      throw new Error(`Expected a revert, got ${JSON.stringify(inverse)}`);
    }

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      prisma.lessonWord.findUniqueOrThrow({ where: { lessonId_wordId: id } }),
    ).resolves.toMatchObject({ distractors: ["aluguel"], translation: "aluguel" });
  });

  it("fixes one lesson's rows of a word and a sentence by their key", async () => {
    const { lesson, sentence, steps, word } = await languageLessonFixture();
    const spoken = spokenStep(steps);
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [
          {
            id: { lessonId: lesson.id, wordId: sentence.id },
            model: "LessonWord",
            set: { translation: "renda" },
          },
        ],
        reason: "Typo.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining(`No LessonWord with lessonId ${lesson.id}`),
      status: "invalid",
    });

    const result = await proposeContentFix({
      fixes: [
        {
          changes: [
            {
              id: { lessonId: lesson.id, wordId: word.id },
              model: "LessonWord",
              set: { distractors: ["deposit", "bill", "fee"], translation: "o aluguel" },
            },
          ],
        },
        {
          changes: [
            {
              id: { lessonId: lesson.id, sentenceId: sentence.id },
              model: "LessonSentence",
              set: { translation: "Quanto custa o aluguel?" },
            },
          ],
        },
      ],
      reason: "Clearer translations.",
    });

    if (result.status !== "proposed") {
      throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
    }

    const [wordFix, sentenceFix] = result.fixes;

    expect(wordFix).toMatchObject({
      changes: [{ id: word.id, lessonId: lesson.id, model: "LessonWord" }],
      mediaOwed: false,
      unit: "word",
    });

    expect(sentenceFix?.effects).toStrictEqual(
      expect.arrayContaining([
        { kind: "spokenScreensCopied", stepIds: [spoken.id] },
        { kind: "sentenceOrdersOwed", lessonIds: [lesson.id] },
      ]),
    );

    const { key } = await signInApprover();

    for (const fix of result.fixes) {
      // oxlint-disable-next-line no-await-in-loop -- each fix has its own approval
      await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });
    }

    await expect(
      prisma.lessonWord.findUniqueOrThrow({
        where: { lessonId_wordId: { lessonId: lesson.id, wordId: word.id } },
      }),
    ).resolves.toMatchObject({ distractors: ["deposit", "bill", "fee"], translation: "o aluguel" });

    await expect(
      prisma.step.findUniqueOrThrow({ where: { id: spoken.id } }),
    ).resolves.toMatchObject({ content: { translation: "Quanto custa o aluguel?" } });
  });
});
