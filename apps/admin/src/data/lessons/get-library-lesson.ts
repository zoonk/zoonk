import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { prisma, related } from "@zoonk/db";

async function findLesson(lessonId: string) {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .include("chapters", (places) =>
      places
        .orderBy((place) => place.createdAt.asc())
        .include("chapter", (chapter) =>
          chapter
            .select("id", "title")
            .include("courses", (placements) =>
              placements
                .select("level")
                .include("course", (course) => course.select("id", "title")),
            )
            .include("homeCourse", (course) => course.select("id", "title")),
        ),
    )
    .include("homeChapter", (chapter) =>
      chapter.select("id", "title").include("homeCourse", (course) => course.select("id", "title")),
    )
    .include("owner", (owner) => owner.select("email", "id", "name"))
    .include("planItems", (items) => items.count())
    .include("questionThreads", (threads) => threads.count())
    .include("sentences", (rows) =>
      rows
        .orderBy((row) => row.position.asc())
        .include("sentence", (sentence) => sentence.select("audioUrl", "sentence")),
    )
    .include("skills", (rows) => rows.include("skill", (skill) => skill.select("id", "name")))
    .include("steps", (steps) =>
      steps
        .where(CURRENT_STEPS)
        .orderBy((step) => step.position.asc())
        .include("item", (item) => item.select("format", "id"))
        .include("mediaAsset", (asset) => asset.select("id", "kind", "url"))
        .include("sentence", (sentence) => sentence.select("sentence"))
        .include("word", (word) => word.select("word")),
    )
    .include("studyBlocks", (blocks) => blocks.count())
    .include("words", (rows) =>
      rows
        .orderBy((row) => row.position.asc())
        .include("word", (word) => word.select("audioUrl", "word")),
    )
    .first();

  return lesson
    ? {
        ...lesson,
        chapters: lesson.chapters.map((place) => {
          const chapter = related(place.chapter);

          return {
            ...place,
            chapter: {
              ...chapter,
              courses: chapter.courses.map((row) => ({ ...row, course: related(row.course) })),
            },
          };
        }),
        sentences: lesson.sentences.map((row) => ({ ...row, sentence: related(row.sentence) })),
        skills: lesson.skills.map((row) => ({ ...row, skill: related(row.skill) })),
        words: lesson.words.map((row) => ({ ...row, word: related(row.word) })),
      }
    : null;
}

/** Attempts point at steps with SetNull, so a rewritten lesson starts over at zero. */
async function countStepAnswers(stepIds: string[]) {
  const rows = await prisma.orm.public.Attempt.where((attempt) => attempt.stepId.in(stepIds))
    .groupBy("stepId", "isCorrect")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  return rows.reduce((answers, row) => {
    const stepId = row.stepId ?? "";
    const current = answers.get(stepId) ?? { correct: 0, total: 0 };

    return answers.set(stepId, {
      correct: current.correct + (row.isCorrect ? row.count : 0),
      total: current.total + row.count,
    });
  }, new Map<string, { correct: number; total: number }>());
}

type StepCountRow = { count: number; stepId: string | null };

function countsByStep(rows: readonly StepCountRow[]): Map<string | null, number> {
  return new Map(rows.map((row) => [row.stepId, row.count]));
}

/** Counted for this lesson's screens in one query each. */
async function countStepRows(stepIds: string[]) {
  const [answerExplanations, exampleLines, mistakes] = await Promise.all([
    prisma.orm.public.AnswerExplanation.where((row) => row.stepId.in(stepIds))
      .groupBy("stepId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.StepExampleLine.where((row) => row.stepId.in(stepIds))
      .groupBy("stepId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.Mistake.where((row) => row.stepId.in(stepIds))
      .groupBy("stepId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
  ]);

  const counts = {
    answerExplanations: countsByStep(answerExplanations),
    exampleLines: countsByStep(exampleLines),
    mistakes: countsByStep(mistakes),
  };

  return (stepId: string) => ({
    answerExplanations: counts.answerExplanations.get(stepId) ?? 0,
    exampleLines: counts.exampleLines.get(stepId) ?? 0,
    mistakes: counts.mistakes.get(stepId) ?? 0,
  });
}

export async function getLibraryLesson(lessonId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const lesson = await findLesson(lessonId);

  if (!lesson) {
    return null;
  }

  const stepIds = lesson.steps.map((step) => step.id);

  const [answers, stepCounts] = await Promise.all([
    countStepAnswers(stepIds),
    countStepRows(stepIds),
  ]);

  return {
    answers,
    lesson: {
      ...lesson,
      steps: lesson.steps.map((step) => ({ ...step, _count: stepCounts(step.id) })),
    },
  };
}

export type LibraryLessonDetail = NonNullable<Awaited<ReturnType<typeof getLibraryLesson>>>;
export type LibraryLessonStep = LibraryLessonDetail["lesson"]["steps"][number];
