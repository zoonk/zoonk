import "server-only";
import { type LanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { FIRST_LESSONS } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { db, matching, tables } from "@zoonk/db";
import { formatLevels } from "../../../language/levels/skill-level-rules";
import { ALPHABET_IDENTITY_PREFIX } from "../alphabet/alphabet-identity";
import { isSceneLesson } from "../scene-lesson-identity";

const MAX_KNOWN_WORDS = 80;

type KnownReading = { readingKey: string; romanization: string | null; word: string };

export type LanguageLessonInputs = {
  /** The words the chapter's earlier lessons taught, as they read there. */
  knownReadings?: KnownReading[];
  learnerLanguage: string;
  skillId: string | null;
  targetLanguage: string;
  writerInput: Omit<LanguageLessonParams, "analytics" | "model" | "reasoning" | "useFallback">;
};

type LanguageLessonState =
  | { status: "notClaimed" }
  | { status: "notLanguageLesson" }
  | { inputs: LanguageLessonInputs; status: "ready" };

type LessonRow = NonNullable<Awaited<ReturnType<typeof findLesson>>>;

/** Where the lesson sits in its chapter and its chapter in its course, or null outside of one. */
async function findPlacement({ homeChapter, id }: LessonRow) {
  const placement = homeChapter
    ? await db.query.chapterLessons.findFirst({
        where: { chapterId: homeChapter.id, lessonId: id },
      })
    : null;

  if (!homeChapter || !placement) {
    return null;
  }

  const { homeCourseId, id: chapterId } = homeChapter;

  const [lessonsBefore, chapter] = await Promise.all([
    db.$count(
      tables.chapterLessons,
      // A reading lesson has its own number, so it never moves the ones after it.
      matching.chapterLessons({
        chapterId,
        lesson: { NOT: { identityKey: { like: `${ALPHABET_IDENTITY_PREFIX}%` } } },
        position: { lt: placement.position },
      }),
    ),
    homeCourseId
      ? db.query.courseChapters.findFirst({ where: { chapterId, courseId: homeCourseId } })
      : null,
  ]);

  return { chapter, chapterId, lessonsBefore, position: placement.position };
}

type Placement = Awaited<ReturnType<typeof findPlacement>>;

/** What the chapter's earlier lessons taught and showed, the only earlier forms a beginner builds with. */
async function findChapterForms({
  lesson,
  placement,
}: {
  lesson: LessonRow;
  placement: Placement;
}) {
  const chapterId = placement?.chapterId ?? lesson.homeChapter?.id;

  if (!chapterId) {
    return { chapterLines: [], knownReadings: [], lastWords: [] };
  }

  const before = placement ? { position: { lt: placement.position } } : {};
  const earlier = { lesson: { chapters: { chapterId, ...before } }, lessonId: { ne: lesson.id } };

  const [words, sentences] = await Promise.all([
    db.query.lessonWords.findMany({
      limit: MAX_KNOWN_WORDS,
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
      where: earlier,
      with: {
        lesson: {
          columns: {},
          with: { chapters: { columns: { position: true }, where: { chapterId } } },
        },
        word: { columns: { readingKey: true, romanization: true, word: true } },
      },
    }),
    db.query.lessonSentences.findMany({
      columns: {},
      limit: MAX_KNOWN_WORDS,
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
      where: earlier,
      with: { sentence: { columns: { sentence: true } } },
    }),
  ]);

  const positionOf = (row: (typeof words)[number]) => row.lesson.chapters[0]?.position ?? -1;
  const lastPosition = Math.max(...words.map((row) => positionOf(row)));

  return {
    chapterLines: [...new Set(sentences.map((row) => row.sentence.sentence))],
    knownReadings: words.map((row) => row.word),
    lastWords: placement
      ? words.filter((row) => positionOf(row) === lastPosition).map((row) => row.word.word)
      : [],
  };
}

/** The words the band's earlier chapters taught, which this learner's own path may have skipped. */
async function findBandWords(placement: Placement): Promise<string[]> {
  const chapter = placement?.chapter;

  if (!chapter) {
    return [];
  }

  const words = await db.query.lessonWords.findMany({
    columns: {},
    limit: MAX_KNOWN_WORDS,
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
    where: {
      lesson: {
        homeChapter: {
          courses: {
            courseId: chapter.courseId,
            level: chapter.level,
            position: { lt: chapter.position },
          },
        },
      },
    },
    with: { word: { columns: { word: true } } },
  });

  return [...new Set(words.map((row) => row.word.word))];
}

/** 1 to 5 for the lessons that open a beginner course: its first chapter's first five. */
async function findFirstLesson(placement: Placement): Promise<number | null> {
  if (placement?.chapter?.level !== "beginner" || placement.lessonsBefore >= FIRST_LESSONS) {
    return null;
  }

  const { courseId, level, position } = placement.chapter;

  const chaptersBefore = await db.$count(
    tables.courseChapters,
    matching.courseChapters({ courseId, level, position: { lt: position } }),
  );

  return chaptersBefore === 0 ? placement.lessonsBefore + 1 : null;
}

async function findLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: { id: lessonId },
      with: {
        homeChapter: {
          with: { goalSkills: { columns: {}, with: { skill: { columns: { cefrLevel: true } } } } },
        },
        skills: {
          orderBy: { createdAt: "asc" },
          with: { skill: { columns: { cefrLevel: true } } },
        },
      },
    })
    .then((row) => row ?? null);
}

async function toInputs(
  lesson: LessonRow & { targetLanguage: string },
): Promise<LanguageLessonInputs> {
  const unit = lesson.homeChapter;
  const placement = await findPlacement(lesson);

  const [{ chapterLines, knownReadings, lastWords }, knownWords, firstLesson] = await Promise.all([
    findChapterForms({ lesson, placement }),
    findBandWords(placement),
    findFirstLesson(placement),
  ]);

  // Finer skills have no level, so a lesson linked only to them takes its unit's plan skills' levels.
  const lessonLevels = lesson.skills.flatMap(({ skill }) => skill.cefrLevel ?? []);

  const levels =
    lessonLevels.length > 0
      ? lessonLevels
      : (unit?.goalSkills ?? []).flatMap(({ skill }) => skill.cefrLevel ?? []);

  return {
    knownReadings,
    learnerLanguage: lesson.language,
    skillId: lesson.skills[0]?.skillId ?? null,
    targetLanguage: lesson.targetLanguage,
    writerInput: {
      chapterLines,
      chapterWords: [...new Set(knownReadings.map((row) => row.word))],
      firstLesson,
      knownWords,
      lastWords,
      learnerLanguage: lesson.language,
      lessonCanDo: lesson.canDo,
      lessonDescription: lesson.description,
      lessonTitle: lesson.title,
      level: formatLevels({ band: lesson.level, levels }),
      scene: isSceneLesson(lesson),
      targetLanguage: lesson.targetLanguage,
      unitCanDos: unit?.objectives ?? [],
      unitTitle: unit?.title ?? lesson.title,
    },
  };
}

/** Internal: the calling workflow must hold the lesson's content claim. */
export async function loadLanguageLessonInputs({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<LanguageLessonState> {
  const lesson = await findLesson(lessonId);

  if (lesson?.contentStatus !== "running" || lesson.contentRunId !== workflowRunId) {
    return { status: "notClaimed" };
  }

  if (!lesson.targetLanguage) {
    return { status: "notLanguageLesson" };
  }

  return {
    inputs: await toInputs({ ...lesson, targetLanguage: lesson.targetLanguage }),
    status: "ready",
  };
}

/** What the writer was given for a written language lesson, or null for any other lesson. */
export async function readLanguageLessonInputs(
  lessonId: string,
): Promise<LanguageLessonInputs | null> {
  const lesson = await findLesson(lessonId);

  return lesson?.targetLanguage
    ? toInputs({ ...lesson, targetLanguage: lesson.targetLanguage })
    : null;
}
