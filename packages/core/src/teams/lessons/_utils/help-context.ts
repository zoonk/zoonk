import "server-only";
import {
  type LessonCompanyContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type TransactionClient } from "@zoonk/db";
import { getScreenSteps, toStepContext } from "../../../lesson-player/_utils/step-context";
import { getStepSampleAnswer } from "../../../lesson-player/_utils/step-sample-answer";
import { toStoredAnswer } from "../../../lesson-player/_utils/stored-answer";
import { gradeStepAnswer } from "../../../lesson-player/grade-step-answer";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../../lesson-player/playable-lesson";
import { type OwnDb } from "../../access/own-db";
import { type SavedAnswer, isMarked } from "./own-answers";

/** Enough for any course's documents, and never so many that the lesson gets lost among them. */
const MOST_RULES = 200;

/** The rules somebody said yes to for this course, with the page each is on. A document itself is never read. */
export async function readCompanyContext(
  { db, tx }: { db: OwnDb; tx: TransactionClient },
  { keeperId, trainingId }: { keeperId: string | null; trainingId: string },
): Promise<LessonCompanyContext> {
  const [points, keeper] = await Promise.all([
    db.teamsPoint.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MOST_RULES,
      where: { trainingId },
    }),
    keeperId ? db.names.findFirst({ where: { id: keeperId } }) : null,
  ]);

  const sources = await tx.source.findMany({
    select: { id: true, title: true },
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

/** What they answered and what's right, only once their own answer to this screen was saved and marked. */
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

/** What help reads: the screen they're on, what the lesson teaches, their own answer once it's marked, and the rules. */
export function toHelpContext({
  company,
  courseTitle,
  lesson,
  saved,
  stepId,
}: {
  company: LessonCompanyContext;
  courseTitle: string;
  /** Laid out as they see it. */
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
