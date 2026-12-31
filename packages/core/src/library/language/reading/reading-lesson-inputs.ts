import "server-only";
import { type AlphabetLessonInputs } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { type Filter, db, matching, sql, tables } from "@zoonk/db";
import { type ReadingLessonSigns, pickReadingSigns } from "@zoonk/utils/script-signs";

const MAX_WORDS = 40;
const SIGNS_LOCK_NAMESPACE = 51_887;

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

type ReadingLesson = {
  homeChapterId: string | null;
  identityKey: string;
  language: string;
  targetLanguage: string;
};

/**
 * Picks the lesson's signs once and keeps them on it, before anything is written. Two lessons of a
 * script picked at the same moment take turns, so neither has a sign of the other's.
 */
async function claimSigns({
  claim,
  lesson: { identityKey, language: learnerLanguage, targetLanguage },
  words,
}: {
  claim: Filter<"lessons">;
  lesson: ReadingLesson;
  words: readonly ReadingWord[];
}): Promise<ReadingLessonSigns | null> {
  const number = readNumber(identityKey);
  const script = identityKey.slice(0, identityKey.lastIndexOf(":") + 1);

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(${SIGNS_LOCK_NAMESPACE}::int, hashtext(${`${learnerLanguage}/${script}`}))::text`,
    );

    const lessons = await tx.query.lessons.findMany({
      columns: { identityKey: true, readingSigns: true },
      where: { identityKey: { like: `${script}%` }, language: learnerLanguage },
    });

    const picked = pickReadingSigns({
      learnerLanguage,
      lesson: number,
      picks: new Map(
        lessons
          .filter((row) => row.readingSigns.length > 0)
          .map((row) => [readNumber(row.identityKey), row.readingSigns]),
      ),
      targetLanguage,
      words: words.map(({ word }) => word),
    });

    const { rowCount } = await tx
      .update(tables.lessons)
      .set({ readingSigns: picked.signs.map(({ sign }) => sign) })
      .where(matching.lessons(claim));

    return rowCount ? picked : null;
  });
}

/**
 * Null unless `workflowRunId` holds the lesson's content claim. Code decides the signs: the
 * chapter's own words first, then the script's next ones, so the lessons together complete it.
 */
export async function loadReadingLessonInputs({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<ReadingLessonInputs | null> {
  const claim = {
    contentRunId: workflowRunId,
    contentStatus: "running",
    id: lessonId,
  } satisfies Filter<"lessons">;

  const lesson = await db.query.lessons.findFirst({
    columns: {
      homeChapterId: true,
      identityKey: true,
      language: true,
      stage: true,
      targetLanguage: true,
    },
    where: claim,
  });

  if (!lesson?.targetLanguage) {
    return null;
  }

  const { language: learnerLanguage, targetLanguage } = lesson;
  const words = await findChapterWords({ chapterId: lesson.homeChapterId, lessonId });
  const picked = await claimSigns({ claim, lesson: { ...lesson, targetLanguage }, words });

  return (
    picked && {
      learnerLanguage,
      picked,
      targetLanguage,
      writerInput: {
        completes: picked.completes,
        lesson: readNumber(lesson.identityKey),
        readerStage: lesson.stage,
        reads: picked.words,
        signs: picked.signs.map(({ symbol }) => symbol),
        words,
      },
    }
  );
}
