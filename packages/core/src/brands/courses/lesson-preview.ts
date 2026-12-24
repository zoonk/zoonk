import "server-only";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { playableStep } from "../../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../../lesson-player/_utils/load-playable-steps";
import {
  assignScene,
  lessonSeed,
  showLessonSteps,
} from "../../lesson-player/_utils/shown-step-options";
import {
  type LessonStepAnswer,
  type LessonStepCheckResult,
  lessonStepAnswerSchema,
} from "../../lesson-player/contract";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../lesson-player/playable-lesson";
import { type LessonScreenSuggestion } from "../../lesson-questions/contract";
import { findAnswerExplanation } from "../../library/items/answer-explanations";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

/** What the buddy already has to say on a screen, by the suggestion that asks for it. */
type ReadyAnswers = Partial<Record<LessonScreenSuggestion, string>>;

export type LessonPreview = {
  lesson: PlayableLibraryLesson;
  /** By the screen's id. */
  readyAnswers: Record<string, ReadyAnswers>;
};

async function readReadyAnswers(stepIds: readonly string[]): Promise<Record<string, ReadyAnswers>> {
  const answers = await prisma.orm.public.TutorSharedAnswer.where((row) =>
    row.stepId.in([...stepIds]),
  ).all();

  const byStep = Map.groupBy(answers, (answer) => answer.stepId);

  return Object.fromEntries(
    [...byStep].map(([stepId, ready]) => [
      stepId,
      Object.fromEntries(ready.map(({ answer, suggestion }) => [suggestion, answer])),
    ]),
  );
}

/**
 * One of the company's lessons as its learners play it, for someone on its team to try. Nobody
 * becomes a learner by reading it: no plan, consent, run or allowance is involved.
 */
export async function getLessonPreview({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { preview: LessonPreview; status: "ready" }> {
  "use cache: private";

  const actor = await getBrandReader(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const loaded = isUuid(lessonId) ? await getLoadedPlayableLesson(lessonId.toLowerCase()) : null;

  if (
    loaded?.result.status !== "ready" ||
    loaded.access.organizationId !== actor.organizationId ||
    loaded.access.ownerId !== null
  ) {
    return { status: "notFound" };
  }

  const { lesson } = loaded.result;

  return {
    preview: {
      lesson: {
        ...lesson,
        steps: showLessonSteps({
          finishedAt: null,
          lesson: { ...lesson, visibility: loaded.access.visibility },
          steps: lesson.steps,
          userId: actor.userId,
        }),
      },
      readyAnswers: await readReadyAnswers(lesson.steps.map((step) => step.id)),
    },
    status: "ready",
  };
}

const previewAnswerSchema = z.strictObject({
  answer: lessonStepAnswerSchema,
  stepId: uuidSchema(),
});

export type PreviewAnswer = z.infer<typeof previewAnswerSchema>;

export type PreviewCheck =
  | BrandRefusal
  | {
      /** Why a typed answer is wrong, where someone already wrote it. */
      explanation: string | null;
      result: LessonStepCheckResult;
      status: "checked";
    }
  | { status: "invalid" };

const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/u;

/** A number none of the right answers has is wrong without anyone reading it. */
function isWrongNumber({
  answer,
  step,
}: {
  answer: LessonStepAnswer;
  step: PlayableLibraryStep;
}): boolean {
  if (step.kind !== "typedAnswer" || answer.kind !== "typedAnswer") {
    return false;
  }

  const typed = normalizeTypedAnswer(answer.text);
  const accepted = (step.content.acceptedAnswers ?? []).map((text) => normalizeTypedAnswer(text));

  return (
    PLAIN_NUMBER.test(typed) &&
    accepted.some((text) => PLAIN_NUMBER.test(text)) &&
    !accepted.some((text) => text.split(" ").includes(typed))
  );
}

async function findWrittenExplanation({
  answer,
  language,
  step,
}: {
  answer: LessonStepAnswer;
  language: string;
  step: PlayableLibraryStep;
}): Promise<string | null> {
  if (step.kind !== "typedAnswer" || answer.kind !== "typedAnswer") {
    return null;
  }

  const found = await findAnswerExplanation({
    answer: answer.text,
    language,
    target: { stepId: step.id },
  });

  return found?.explanation ?? null;
}

/**
 * Grades an answer someone on the team gave while trying a lesson, by code alone, and saves nothing.
 * Words only a model could judge come back unchecked, unless they're a wrong answer the lesson
 * already explains or another number.
 */
export async function checkPreviewAnswer({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PreviewCheck> {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const parsed = previewAnswerSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { answer, stepId } = parsed.data;
  const { userId } = actor;

  // Any version: the lesson may have been published again while they were in it.
  const row = await prisma.orm.public.Step.where({ id: stepId, staged: false })
    .where((step) => step.lesson.some({ organizationId: actor.organizationId, ownerId: null }))
    .with(playableStep)
    .include("lesson")
    .first();

  if (!row) {
    return { status: "notFound" };
  }

  const lesson = related(row.lesson);
  const [loaded] = await loadPlayableSteps({ lesson, rows: [row] });

  if (!loaded) {
    return { status: "invalid" };
  }

  const step = assignScene({
    language: lesson.language,
    seed: `${lessonSeed(userId, lesson.id, null)}:${stepId}`,
    step: loaded,
  });

  const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false, userId });

  if (!verdict) {
    return { status: "invalid" };
  }

  const explanation = verdict.checked
    ? null
    : await findWrittenExplanation({ answer, language: lesson.language, step });

  const isWrong = !verdict.checked && (explanation !== null || isWrongNumber({ answer, step }));

  return {
    explanation,
    result: toCheckResult({
      savedMistake: false,
      verdict: isWrong ? { ...verdict, checked: true, score: 0 } : verdict,
    }),
    status: "checked",
  };
}
