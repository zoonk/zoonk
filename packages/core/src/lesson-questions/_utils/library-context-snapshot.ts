import "server-only";
import {
  type LessonQuestionStepContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { and, jsonAt, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { findOpenedVersion, findPlayableLessonRow } from "../../lesson-player/_utils/lesson-rows";
import { findLastLessonFinish } from "../../lesson-player/_utils/lesson-runs";
import { loadPlayableSteps } from "../../lesson-player/_utils/load-playable-steps";
import { needsPrivateCheck } from "../../lesson-player/_utils/private-check";
import {
  assignScene,
  lessonSeed,
  showLessonSteps,
  showStepOptions,
} from "../../lesson-player/_utils/shown-step-options";
import { isAnswerableStep } from "../../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { getAnsweredShowing, getMistakeShowing } from "../../mistakes/mistake-item";
import { loadMistakeReplay } from "../../mistakes/mistake-replay";
import { type LessonScopeContextInput } from "../contract";
import { withoutDrawingRequests } from "./drawing-requests";
import { findPrivateCheck, getAnswerContext } from "./library-answer-context";
import { type QuestionLessonContext } from "./question-access";

function toStepContext({
  step,
  stepNumber,
}: {
  step: PlayableLibraryStep;
  stepNumber: number;
}): LessonQuestionStepContext {
  return {
    answerable: isAnswerableStep(step),
    content: withoutDrawingRequests("exercise" in step ? step.exercise : step.content),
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

function isTeachingStep(step: PlayableLibraryStep): boolean {
  return !isAnswerableStep(step) && !(step.kind === "hook" && step.content.variant === "guess");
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
    context: toStepContext({
      step: step.id === activeStep.id ? activeStep : step,
      stepNumber: index + 1,
    }),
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
  learner,
  lesson,
}: {
  context: Exclude<LessonScopeContextInput, { kind: "lesson" }>;
  learner: LearnerScope;
  lesson: QuestionLessonContext;
}) {
  const { userId } = learner;
  const { mistakeId } = context;

  const mistake = mistakeId
    ? await prisma.orm.public.Mistake.where({ id: mistakeId })
        .where(visibleMistakeWhere)
        .where(mistakesOf(learner))
        .first()
    : null;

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
    context.kind === "answer" || needsPrivateCheck(replay.lesson.step)
      ? await prisma.orm.public.Attempt.where((row, tools) =>
          and(
            jsonAt(tools, row.answer, ["practiceMistakeId"]).eq(mistake.id),
            row.userId.eq(userId),
          ),
        )
          .orderBy((row) => row.answeredAt.desc())
          .select("answer", "isCorrect")
          .first()
      : null;

  const seed = getAnsweredShowing({ answer: practiced?.answer, mistake });
  const full = replay.lesson.step;

  const step =
    needsPrivateCheck(full) &&
    practiced &&
    (context.kind === "answer" || seed === getMistakeShowing(mistake))
      ? assignScene({ language: replay.lesson.language, seed: `${seed}:${full.id}`, step: full })
      : showStepOptions({
          lesson: replay.lesson,
          seed: context.kind === "answer" ? seed : getMistakeShowing(mistake),
          step: full,
        });

  const answer =
    context.kind === "answer"
      ? await getAnswerContext({
          answer: context.answer,
          language: replay.lesson.language,
          mistakeId: mistake.id,
          recorded: practiced,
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
  learner,
  lesson,
}: {
  context: LessonScopeContextInput;
  learner: LearnerScope;
  lesson: QuestionLessonContext;
}) {
  const { userId } = learner;

  if (context.kind !== "lesson" && context.mistakeId) {
    return buildMistakeContext({ context, learner, lesson });
  }
  // Use the learner's opened version even when a background check has replaced it.
  const [version, finishedAt] = await Promise.all([
    findOpenedVersion({
      lessonId: lesson.id,
      stepIds: getContextStepIds(context).filter((id) => isUuid(id)),
      userId,
    }),
    findLastLessonFinish({ ...learner, lessonId: lesson.id }),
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

  const shown = context.kind === "lesson" ? null : steps[0];

  const full =
    shown && needsPrivateCheck(shown) ? loaded.find((step) => step.id === shown.id) : null;

  const recorded = full
    ? await findPrivateCheck({ finishedAt, learner, lessonId: lesson.id, stepId: full.id })
    : null;

  const activeStep =
    full && recorded
      ? assignScene({
          language: row.language,
          seed: `${lessonSeed(userId, lesson.id, finishedAt)}:${full.id}`,
          step: full,
        })
      : shown;

  const answer =
    context.kind === "answer" && activeStep
      ? await getAnswerContext({
          answer: context.answer,
          language: row.language,
          recorded,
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
