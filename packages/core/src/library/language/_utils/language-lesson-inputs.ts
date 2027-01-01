import "server-only";
import { type LanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { type ShownWording } from "@zoonk/ai/tasks/language/language-lesson-inputs";
import { FIRST_LESSONS } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { db, matching, tables } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { formatLevels } from "../../../language/levels/skill-level-rules";
import { CURRENT_STEPS } from "../../lessons/lesson-versions";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { IS_READING_LESSON } from "../reading/reading-lesson-identity";
import { isSceneLesson } from "../scene-lesson-identity";

const MAX_KNOWN_WORDS = 80;

type KnownReading = { readingKey: string; romanization: string | null; word: string };

export type LanguageLessonInputs = {
  /** The words the chapter's earlier lessons taught, as they read there. */
  knownReadings?: KnownReading[];
  /** How the band's earlier chapters spell their words in letters. */
  knownSpellings?: Pick<KnownReading, "romanization" | "word">[];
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
        lesson: { NOT: IS_READING_LESSON },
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

function positionOf(row: { lesson: { chapters: { position: number }[] } }): number {
  return row.lesson.chapters[0]?.position ?? -1;
}

/**
 * What the chapter's earlier lessons taught and showed, the only earlier forms a beginner builds
 * with.
 */
async function findChapterForms({
  lesson,
  placement,
}: {
  lesson: LessonRow;
  placement: Placement;
}) {
  const chapterId = placement?.chapterId ?? lesson.homeChapter?.id;

  if (!chapterId) {
    return {
      chapterLines: [],
      chapterWording: [],
      knownReadings: [],
      lastWords: [],
      theirLines: [],
    };
  }

  const before = placement ? { position: { lt: placement.position } } : {};
  const earlier = { lesson: { chapters: { chapterId, ...before } }, lessonId: { ne: lesson.id } };

  const chapterPosition = {
    columns: {},
    with: { chapters: { columns: { position: true }, where: { chapterId } } },
  } as const;

  const [words, sentences, replies] = await Promise.all([
    db.query.lessonWords.findMany({
      limit: MAX_KNOWN_WORDS,
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
      where: earlier,
      with: {
        lesson: chapterPosition,
        word: { columns: { readingKey: true, romanization: true, word: true } },
      },
    }),
    db.query.lessonSentences.findMany({
      columns: { explanation: true, translation: true },
      limit: MAX_KNOWN_WORDS,
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
      where: earlier,
      with: {
        lesson: chapterPosition,
        sentence: { columns: { romanization: true, sentence: true } },
      },
    }),
    db.query.steps.findMany({
      columns: { content: true },
      limit: MAX_KNOWN_WORDS,
      // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
      orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
      where: { ...earlier, ...CURRENT_STEPS, kind: "reply" },
      with: { lesson: chapterPosition },
    }),
  ]);

  // A turn's thread ends on what the other person has just said.
  const theirs = replies
    .toSorted((one, other) => positionOf(one) - positionOf(other))
    .flatMap(({ content }) => {
      const parsed = safeParseStepContent("reply", content);
      const said = parsed.success ? parsed.data.thread.at(-1) : undefined;
      return parsed.success && said ? { partner: parsed.data.partner, text: said.text } : [];
    });

  const lastPosition = Math.max(...words.map((row) => positionOf(row)));

  return {
    chapterLines: [...new Set(sentences.map((row) => row.sentence.sentence))],
    chapterWording: [
      ...words.map((row) => ({
        at: positionOf(row),
        pronunciation: row.pronunciation,
        romanization: row.word.romanization,
        text: row.word.word,
        translation: row.translation,
      })),
      ...sentences.map((row) => ({
        at: positionOf(row),
        explanation: row.explanation,
        romanization: row.sentence.romanization,
        text: row.sentence.sentence,
        translation: row.translation,
      })),
    ]
      .toSorted((one, other) => one.at - other.at)
      .map(({ at: _at, ...wording }): ShownWording => wording),
    knownReadings: words.map((row) => row.word),
    lastWords: placement
      ? words.filter((row) => positionOf(row) === lastPosition).map((row) => row.word.word)
      : [],
    theirLines: uniqueBy(theirs, ({ partner, text }) => `${partner}: ${text}`),
  };
}

/** The words the band's earlier chapters taught, which this learner's own path may have skipped. */
async function findBandWords(placement: Placement) {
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
    with: { word: { columns: { romanization: true, word: true } } },
  });

  return words.map((row) => row.word);
}

/**
 * Where the lesson's chapter sits in a beginner course, and its number among the first five lessons.
 * A chapter for someone who already talks can be written before the ones that go ahead of it, so its
 * own level says it's no opening, whatever its place.
 */
async function findOpening({
  levels,
  placement,
}: {
  levels: readonly CefrLevel[];
  placement: Placement;
}): Promise<{ chaptersBefore: number | null; firstLesson: number | null }> {
  const talks = levels.length > 0 && !levels.includes("A1");

  if (placement?.chapter?.level !== "beginner" || talks) {
    return { chaptersBefore: null, firstLesson: null };
  }

  const { courseId, level, position } = placement.chapter;

  const chaptersBefore = await db.$count(
    tables.courseChapters,
    matching.courseChapters({ courseId, level, position: { lt: position } }),
  );

  const opensCourse = chaptersBefore === 0 && placement.lessonsBefore < FIRST_LESSONS;

  return { chaptersBefore, firstLesson: opensCourse ? placement.lessonsBefore + 1 : null };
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
  const unitLevels = (unit?.goalSkills ?? []).flatMap(({ skill }) => skill.cefrLevel ?? []);

  const [{ knownReadings, ...forms }, bandWords, opening] = await Promise.all([
    findChapterForms({ lesson, placement }),
    findBandWords(placement),
    findOpening({ levels: unitLevels, placement }),
  ]);

  // Finer skills have no level, so a lesson linked only to them takes its unit's plan skills' levels.
  const lessonLevels = lesson.skills.flatMap(({ skill }) => skill.cefrLevel ?? []);
  const levels = lessonLevels.length > 0 ? lessonLevels : unitLevels;

  return {
    knownReadings,
    knownSpellings: bandWords,
    learnerLanguage: lesson.language,
    skillId: lesson.skills[0]?.skillId ?? null,
    targetLanguage: lesson.targetLanguage,
    writerInput: {
      ...forms,
      ...opening,
      chapterWords: [...new Set(knownReadings.map((row) => row.word))],
      knownWords: [...new Set(bandWords.map(({ word }) => word))],
      learnerLanguage: lesson.language,
      lessonCanDo: lesson.canDo,
      lessonDescription: lesson.description,
      lessonTitle: lesson.title,
      level: formatLevels({ band: lesson.level, levels }),
      readerStage: lesson.stage,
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
