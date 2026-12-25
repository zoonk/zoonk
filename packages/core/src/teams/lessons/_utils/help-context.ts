import "server-only";
import {
  type LessonCompanyContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type TransactionClient, asc } from "@zoonk/db";
import { getScreenSteps, toStepContext } from "../../../lesson-player/_utils/step-context";
import { getStepSampleAnswer } from "../../../lesson-player/_utils/step-sample-answer";
import { toStoredAnswer } from "../../../lesson-player/_utils/stored-answer";
import { gradeStepAnswer } from "../../../lesson-player/grade-step-answer";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../../lesson-player/playable-lesson";
import { type OwnDb } from "../../access/own-db";
import { type SavedAnswer } from "./own-answers";
import { isMarked } from "./saved-verdict";

const MOST_RULES = 200;

/** The rules somebody said yes to for this course. A document itself is never read. */
export async function readCompanyContext(
  { db, tx }: { db: OwnDb; tx: TransactionClient },
  { keeperId, trainingId }: { keeperId: string | null; trainingId: string },
): Promise<LessonCompanyContext> {
  const [points, keeper] = await Promise.all([
    db.query.teamsPoints.findMany({
      limit: MOST_RULES,
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { trainingId },
    }),
    keeperId ? db.names.findFirst({ where: { id: keeperId } }) : null,
  ]);

  const sources = await tx.query.sources.findMany({
    columns: { id: true, title: true },
    where: { id: { in: points.flatMap(({ sourceId }) => sourceId ?? []) } },
  });

  const titles = new Map(sources.map(({ id, title }) => [id, title]));

  return {
    keeper: keeper?.name ?? null,
    rules: points.map(({ page, sourceId, words }) => ({
      document: titles.get(sourceId ?? "") ?? null,
      page,
      words,
    })),
  };
}

/** Only once their own answer to this screen was saved and marked. */
function toAnswerContext({
  language,
  saved,
  step,
  targetLanguage,
}: {
  language: string;
  saved: SavedAnswer | undefined;
  step: PlayableLibraryStep;
  targetLanguage: string | null;
}): LessonScopeContext["answer"] {
  const { answer, verdict } = saved ?? {};

  if (!saved || !answer || !isMarked(saved)) {
    return null;
  }

  const isCorrect = verdict === "right";

  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return {
      correctAnswer: isCorrect ? null : getStepSampleAnswer(step),
      feedback: null,
      isCorrect,
      selectedAnswer: answer.text,
    };
  }

  const graded = gradeStepAnswer({
    answer: toStoredAnswer({ answer, language: targetLanguage, step }),
    language,
    step,
  });

  return graded?.answerText
    ? {
        correctAnswer: graded.correctAnswer,
        feedback: graded.feedback,
        isCorrect,
        selectedAnswer: graded.answerText,
      }
    : null;
}

export function toHelpContext({
  company,
  courseTitle,
  lesson,
  saved,
  stepId,
}: {
  company: LessonCompanyContext;
  courseTitle: string;
  lesson: PlayableLibraryLesson;
  saved: SavedAnswer | undefined;
  stepId: string | null;
}): LessonScopeContext {
  const { description, language, steps, targetLanguage, title } = lesson;
  const activeStep = steps.find(({ id }) => id === stepId);

  const answer = activeStep
    ? toAnswerContext({ language, saved, step: activeStep, targetLanguage })
    : null;

  const place = {
    answer,
    chapter: { description: null, title: courseTitle },
    company,
    course: { description: null, language, targetLanguage, title: courseTitle },
    lesson: { description, kind: "library", language, title },
    version: 1,
  } as const;

  return activeStep
    ? {
        ...place,
        ...getScreenSteps({ activeStep, steps }),
        scope: { kind: answer ? "answer" : "step" },
      }
    : {
        ...place,
        lessonSteps: steps.map((step, index) => toStepContext({ step, stepNumber: index + 1 })),
        scope: { kind: "lesson" },
        step: null,
      };
}
