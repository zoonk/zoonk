import { generateAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { db, foundRow, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { claimLibraryGeneration } from "../../claims/generation-claim";
import { getReadingLessonKey } from "../reading-lesson-identity";
import { publishAlphabetLesson, writeAlphabetLesson } from "./write-alphabet-lesson";

type ChapterWord = { romanization: string; translation: string; word: string };

/** Writes a card for every sign code asks for, except the ones left out. */
function mockCards(leaveOut: readonly string[] = []) {
  vi.mocked(generateAlphabetLesson).mockImplementationOnce(async ({ signs }) =>
    taskResult(
      {
        canDo: "Read two words",
        description: "Read the first words you know.",
        intro: [],
        letters: signs
          .filter((symbol) => !leaveOut.includes(symbol))
          .map((symbol) => ({
            audioText: symbol,
            forms: [],
            ipa: "/x/",
            pronunciation: `You hear ${symbol}.`,
            readingAid: "x",
            symbol,
          })),
        script: "The script",
        summary: ["Read one sign at a time."],
        title: "Read two words",
      },
      { model: "openai/gpt-6-luna" },
    ),
  );
}

/** A chapter that taught `words`, closed by the pair's reading lesson `number`, already claimed. */
async function claimReadingLesson({
  language,
  number = 1,
  targetLanguage,
  words = [],
}: {
  language: string;
  number?: number;
  targetLanguage: string;
  words?: ChapterWord[];
}) {
  const organization = await aiOrganizationFixture();
  const chapter = await libraryChapterFixture({ language, targetLanguage });

  const [taught, reading] = await Promise.all([
    libraryLessonFixture({ homeChapterId: chapter.id, language, targetLanguage }),
    libraryLessonFixture({
      homeChapterId: chapter.id,
      identityKey: getReadingLessonKey({ number, targetLanguage }),
      language,
      targetLanguage,
    }),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: taught.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: reading.id, position: 1 }),
  ]);

  await Promise.all(
    words.map(async ({ romanization, translation, word }, position) => {
      const row = await wordFixture({
        organizationId: organization.id,
        romanization,
        targetLanguage,
        word,
      });

      await db
        .insert(tables.lessonWords)
        .values({
          lessonId: taught.id,
          model: "test",
          position,
          promptVersion: "test",
          runId: "test",
          translation,
          wordId: row.id,
        });
    }),
  );

  const workflowRunId = crypto.randomUUID();
  await claimLibraryGeneration({ id: reading.id, target: "lessonContent", workflowRunId });
  return { lessonId: reading.id, workflowRunId };
}

async function writeAndPublish(claim: { lessonId: string; workflowRunId: string }) {
  const written = await writeAlphabetLesson(claim);

  if (written.status !== "written") {
    throw new Error(`The reading lesson wasn't written: ${written.status}`);
  }

  return publishAlphabetLesson({ ...written, ...claim, audioUrls: {} });
}

const LETTERS = "ghijklmnop";

/** A reader language no other test's lessons have, which a locale still parses. */
function freshReader(): string {
  return crypto
    .randomUUID()
    .slice(0, 8)
    .replaceAll(/\d/gu, (digit) => LETTERS[Number(digit)] ?? "");
}

describe(writeAlphabetLesson, () => {
  it("teaches the signs of the chapter's own words, has them read, and never teaches one twice", async () => {
    const language = freshReader();
    const key = crypto.randomUUID().slice(0, 4);

    const claim = await claimReadingLesson({
      language,
      targetLanguage: "ja",
      words: [
        { romanization: "neko", translation: `cat ${key}`, word: "ねこ" },
        { romanization: "inu", translation: `dog ${key}`, word: "いぬ" },
        { romanization: "terebi", translation: `TV ${key}`, word: "テレビ" },
      ],
    });

    mockCards();

    await expect(writeAndPublish(claim)).resolves.toBe(1);

    const first = vi.mocked(generateAlphabetLesson).mock.calls[0]?.[0];

    expect(first?.signs.slice(0, 4)).toStrictEqual(["ね", "こ", "い", "ぬ"]);
    expect(first?.reads).toStrictEqual(["ねこ", "いぬ"]);

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: claim.lessonId },
        with: { steps: { orderBy: { position: "asc" } } },
      }),
    );

    expect(lesson).toMatchObject({ contentStatus: "completed", title: "Read two words" });

    const cat = lesson.steps.find((step) => step.kind === "multipleChoice");

    expect(cat?.content).toMatchObject({
      context: "ねこ",
      options: [
        { isCorrect: true, romanization: "neko", text: `cat ${key}` },
        { isCorrect: false, text: `dog ${key}` },
        { isCorrect: false, text: `TV ${key}` },
      ],
    });

    mockCards();
    await writeAndPublish(await claimReadingLesson({ language, number: 2, targetLanguage: "ja" }));

    const second = vi.mocked(generateAlphabetLesson).mock.calls[1]?.[0];

    expect(second?.signs.length).toBeGreaterThan(0);
    expect(second?.signs.filter((sign) => first?.signs.includes(sign))).toStrictEqual([]);
  });

  it("holds back a lesson that leaves out one of its signs, which no later lesson would teach", async () => {
    const claim = await claimReadingLesson({ language: freshReader(), targetLanguage: "ru" });
    mockCards(["а"]);

    await expect(writeAlphabetLesson(claim)).resolves.toStrictEqual({ status: "heldBack" });

    await expect(
      db.query.lessons.findFirst({ where: { id: claim.lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed" });
  });

  it("writes and publishes nothing for a run that lost the lesson's claim", async () => {
    const claim = await claimReadingLesson({ language: freshReader(), targetLanguage: "ko" });
    const lost = { ...claim, workflowRunId: crypto.randomUUID() };

    await expect(writeAlphabetLesson(lost)).resolves.toStrictEqual({ status: "notClaimed" });

    mockCards();
    const written = await writeAlphabetLesson(claim);

    if (written.status !== "written") {
      throw new Error("Expected a written lesson");
    }

    await expect(publishAlphabetLesson({ ...written, ...lost, audioUrls: {} })).resolves.toBeNull();
  });
});
