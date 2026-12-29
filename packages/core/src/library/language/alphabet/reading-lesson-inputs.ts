import "server-only";
import { type AlphabetLessonInputs } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { db } from "@zoonk/db";
import { type ReadingLessonSigns, pickReadingSigns } from "@zoonk/utils/script-signs";
import { CURRENT_STEPS } from "../../lessons/lesson-versions";
import { parseStepContent } from "../../steps/contract/step-contract";
import { getReadingLessonKey } from "../reading-lesson-identity";

const MAX_WORDS = 40;

type ReadingWord = AlphabetLessonInputs["words"][number];

export type ReadingLessonInputs = {
  learnerLanguage: string;
  picked: ReadingLessonSigns;
  targetLanguage: string;
  writerInput: AlphabetLessonInputs;
};

/** Its place among the course's reading lessons, which its key ends with. */
function readNumber(identityKey: string): number {
  return Number(identityKey.split(":").at(-1)) || 1;
}

async function findChapterWords({
  chapterId,
  lessonId,
}: {
  chapterId: string | null;
  lessonId: string;
}): Promise<ReadingWord[]> {
  if (!chapterId) {
    return [];
  }

  const rows = await db.query.lessonWords.findMany({
    columns: { translation: true },
    limit: MAX_WORDS,
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
    where: { lesson: { chapters: { chapterId } }, lessonId: { ne: lessonId } },
    with: { word: { columns: { romanization: true, word: true } } },
  });

  return rows.map(({ translation, word }) => ({ ...word, translation }));
}

/** What the cards of the reading lessons before this one showed. */
async function findTaughtSigns({
  learnerLanguage,
  number,
  targetLanguage,
}: {
  learnerLanguage: string;
  number: number;
  targetLanguage: string;
}): Promise<string[]> {
  const keys = Array.from({ length: number - 1 }, (_, index) =>
    getReadingLessonKey({ number: index + 1, targetLanguage }),
  );

  const lessons = await db.query.lessons.findMany({
    columns: {},
    where: { identityKey: { in: keys }, language: learnerLanguage },
    with: { steps: { columns: { content: true }, where: { ...CURRENT_STEPS, kind: "alphabet" } } },
  });

  return lessons.flatMap((lesson) =>
    lesson.steps.map((step) => parseStepContent("alphabet", step.content).symbol),
  );
}

/**
 * Null unless `workflowRunId` holds the lesson's content claim. Code decides the signs: the
 * chapter's own words first, then the script's next ones, so the last lesson completes it.
 */
export async function loadReadingLessonInputs({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<ReadingLessonInputs | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: { homeChapterId: true, identityKey: true, language: true, targetLanguage: true },
    where: { contentRunId: workflowRunId, contentStatus: "running", id: lessonId },
  });

  if (!lesson?.targetLanguage) {
    return null;
  }

  const { language: learnerLanguage, targetLanguage } = lesson;
  const number = readNumber(lesson.identityKey);

  const [words, taught] = await Promise.all([
    findChapterWords({ chapterId: lesson.homeChapterId, lessonId }),
    findTaughtSigns({ learnerLanguage, number, targetLanguage }),
  ]);

  const picked = pickReadingSigns({
    learnerLanguage,
    lesson: number,
    targetLanguage,
    taught,
    words: words.map(({ word }) => word),
  });

  return {
    learnerLanguage,
    picked,
    targetLanguage,
    writerInput: {
      completes: picked.completes,
      lesson: number,
      reads: picked.words,
      signs: picked.signs.map(({ symbol }) => symbol),
      words,
    },
  };
}
