import "server-only";
import {
  type LessonQuestionStepContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findOpenedVersion, findPlayableLessonRow } from "../../lesson-player/_utils/lesson-rows";
import { findLastLessonFinish } from "../../lesson-player/_utils/lesson-runs";
import { loadPlayableSteps } from "../../lesson-player/_utils/load-playable-steps";
import { showLessonSteps, showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { gradeStepAnswer } from "../../lesson-player/grade-step-answer";
import { isAnswerableStep, isSituationStep } from "../../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { getAnsweredShowing } from "../../mistakes/mistake-item";
import { loadMistakeReplay } from "../../mistakes/mistake-replay";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type LessonScopeContextInput } from "../contract";
import { type QuestionLessonContext } from "./question-access";

type SnapshotAnswer = NonNullable<LessonScopeContext["answer"]>;

/** A situation's move never counts, but it still asks the learner to act, so it's never given away. */
function asksSomething(step: PlayableLibraryStep): boolean {
  return isAnswerableStep(step) || isSituationStep(step);
}

function toStepContext({
  step,
  stepNumber,
}: {
  step: PlayableLibraryStep;
  stepNumber: number;
}): LessonQuestionStepContext {
  return {
    answerable: asksSomething(step),
    content: "exercise" in step ? step.exercise : step.content,
    kind: step.kind,
    sentence: null,
    stepNumber,
    word: null,
  };
}

function getContextStepIds(context: LessonScopeContextInput): string[] {
  return context.kind === "lesson" ? (context.stepIds ?? []) : [context.stepId];
}

function getRequestedSteps({
  context,
  steps,
}: {
  context: LessonScopeContextInput;
  steps: PlayableLibraryStep[];
}): PlayableLibraryStep[] | null {
  const ids = getContextStepIds(context);

  if (new Set(ids).size !== ids.length || ids.some((id) => !isUuid(id))) {
    return null;
  }

  if (ids.length === 0) {
    return steps;
  }

  const byId = new Map(steps.map((step) => [step.id, step]));
  const requested = ids.flatMap((id) => byId.get(id) ?? []);

  return requested.length === ids.length ? requested : null;
}

/** Model-graded answers must use the recorded verdict the learner actually saw. */
async function getRecordedAnswer({
  answer,
  mistakeId,
  step,
  userId,
}: {
  mistakeId?: string;
  answer: Extract<LessonStepAnswer, { kind: "spokenAnswer" | "typedAnswer" }>;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<SnapshotAnswer | null> {
  const attempt = await prisma.attempt.findFirst({
    orderBy: { answeredAt: "desc" },
    select: { isCorrect: true },
    where: {
      userId,
      ...(mistakeId
        ? { answer: { equals: mistakeId, path: ["practiceMistakeId"] } }
        : { ...NOT_MISTAKE_PRACTICE, stepId: step.id }),
    },
  });

  if (!attempt) {
    return null;
  }

  const correctAnswer =
    (step.kind === "typedAnswer" && step.content.sampleAnswer) ||
    (step.kind === "spokenAnswer" && step.content.targetText) ||
    null;

  return {
    correctAnswer: attempt.isCorrect ? null : correctAnswer,
    feedback: null,
    isCorrect: attempt.isCorrect,
    selectedAnswer: answer.text,
  };
}

async function getAnswerContext({
  answer,
  language,
  mistakeId,
  step,
  targetLanguage,
  userId,
}: {
  answer: LessonStepAnswer;
  mistakeId?: string;
  language: string;
  step: PlayableLibraryStep;
  targetLanguage: string | null;
  userId: string;
}): Promise<SnapshotAnswer | null> {
  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return getRecordedAnswer({ answer, mistakeId, step, userId });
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
        isCorrect: graded.isCorrect,
        selectedAnswer: graded.answerText,
      }
    : null;
}

function isTeachingStep(step: PlayableLibraryStep): boolean {
  return !asksSomething(step) && !(step.kind === "hook" && step.content.variant === "guess");
}

/**
 * A screen's question also gets the screens that teach its idea, often after it, so the tutor can
 * explain what they explain. Other questions and guesses stay out: they hold answers. Numbers follow
 * the lesson, since the client's number counts retried screens again.
 */
function getScreenSteps({
  activeStep,
  steps,
}: {
  activeStep: PlayableLibraryStep;
  steps: PlayableLibraryStep[];
}): Pick<LessonScopeContext, "lessonSteps" | "step"> {
  const numbered = steps.map((step, index) => ({
    active: step.id === activeStep.id,
    context: toStepContext({ step, stepNumber: index + 1 }),
    teaching: isTeachingStep(step),
  }));

  return {
    lessonSteps: numbered
      .filter(({ active, teaching }) => active || teaching)
      .map(({ context }) => context),
    step: numbered.find(({ active }) => active)?.context ?? null,
  };
}

function getLessonPlace(
  lesson: QuestionLessonContext,
): Pick<LessonScopeContext, "chapter" | "course" | "lesson"> {
  const chapter = lesson.homeChapter;
  const course = chapter?.homeCourse;

  return {
    chapter: { description: chapter?.description ?? null, title: chapter?.title ?? lesson.title },
    course: {
      description: course?.description ?? null,
      language: lesson.language,
      targetLanguage: lesson.targetLanguage,
      title: course?.title ?? chapter?.title ?? lesson.title,
    },
    lesson: {
      description: lesson.description,
      kind: "library",
      language: lesson.language,
      title: lesson.title,
    },
  };
}

async function buildMistakeContext({
  context,
  lesson,
  userId,
}: {
  context: Exclude<LessonScopeContextInput, { kind: "lesson" }>;
  lesson: QuestionLessonContext;
  userId: string;
}) {
  const mistake = await prisma.mistake.findFirst({
    where: { ...visibleMistakeWhere, id: context.mistakeId, userId },
  });

  const replay = mistake ? await loadMistakeReplay({ mistake, userId }) : null;

  if (
    !mistake ||
    replay?.kind !== "lesson" ||
    replay.lesson.lessonId !== lesson.id ||
    replay.lesson.step.id !== context.stepId
  ) {
    return { status: "invalidContext" as const };
  }

  const practiced =
    context.kind === "answer"
      ? await prisma.attempt.findFirst({
          orderBy: { answeredAt: "desc" },
          select: { answer: true },
          where: { answer: { equals: mistake.id, path: ["practiceMistakeId"] }, userId },
        })
      : null;

  const step = showStepOptions({
    lesson: replay.lesson,
    seed: getAnsweredShowing({ answer: practiced?.answer, mistake }),
    step: replay.lesson.step,
  });

  const answer =
    context.kind === "answer"
      ? await getAnswerContext({
          answer: context.answer,
          language: replay.lesson.language,
          mistakeId: mistake.id,
          step,
          targetLanguage: replay.lesson.targetLanguage,
          userId,
        })
      : null;

  if (context.kind === "answer" && !answer) {
    return { status: "invalidContext" as const };
  }

  const screen = toStepContext({ step, stepNumber: context.stepNumber });

  const contextSnapshot: LessonScopeContext = {
    ...getLessonPlace(lesson),
    answer,
    lessonSteps: [screen],
    scope: { kind: context.kind },
    step: screen,
    version: 1,
  };

  return {
    contextSnapshot,
    status: "ready" as const,
    stepId: mistake.stepId,
    stepNumber: context.stepNumber,
  };
}

export async function buildLibraryQuestionContextSnapshot({
  context,
  lesson,
  userId,
}: {
  context: LessonScopeContextInput;
  lesson: QuestionLessonContext;
  userId: string;
}) {
  if (context.kind !== "lesson" && context.mistakeId) {
    return buildMistakeContext({ context, lesson, userId });
  }
  // Use the learner's opened version even when a background check has replaced it.
  const [version, finishedAt] = await Promise.all([
    findOpenedVersion({
      lessonId: lesson.id,
      stepIds: getContextStepIds(context).filter((id) => isUuid(id)),
      userId,
    }),
    findLastLessonFinish({ lessonId: lesson.id, userId }),
  ]);

  const row = await findPlayableLessonRow({ lessonId: lesson.id, userId, version });

  if (!row) {
    return { status: "invalidContext" as const };
  }

  const loaded = await loadPlayableSteps({ lesson: row, rows: row.steps });
  const lessonRows = showLessonSteps({ finishedAt, lesson: row, steps: loaded, userId });
  const steps = getRequestedSteps({ context, steps: lessonRows });

  if (!steps) {
    return { status: "invalidContext" as const };
  }

  const activeStep = context.kind === "lesson" ? null : steps[0];

  const answer =
    context.kind === "answer" && activeStep
      ? await getAnswerContext({
          answer: context.answer,
          language: row.language,
          step: activeStep,
          targetLanguage: row.targetLanguage,
          userId,
        })
      : null;

  if (context.kind === "answer" && !answer) {
    return { status: "invalidContext" as const };
  }

  const contextSnapshot: LessonScopeContext = {
    ...getLessonPlace(lesson),
    answer,
    ...(activeStep
      ? getScreenSteps({ activeStep, steps: lessonRows })
      : {
          lessonSteps: steps.map((step, index) => toStepContext({ step, stepNumber: index + 1 })),
          step: null,
        }),
    scope: { kind: context.kind },
    version: 1,
  };

  return {
    contextSnapshot,
    status: "ready" as const,
    stepId: context.kind === "lesson" ? null : context.stepId,
    stepNumber: context.kind === "lesson" ? null : context.stepNumber,
  };
}
