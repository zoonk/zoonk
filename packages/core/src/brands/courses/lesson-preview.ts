import "server-only";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type Filter, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { getCompanyReader } from "../../companies/get-company-reader";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { playableStepInclude } from "../../lesson-player/_utils/lesson-rows";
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
import { type BrandRefusal } from "../_utils/brand-actor";

/** What the buddy already has to say on a screen, by the suggestion that asks for it. */
type ReadyAnswers = Partial<Record<LessonScreenSuggestion, string>>;

export type LessonPreview = {
  lesson: PlayableLibraryLesson;
  /** By the screen's id. */
  readyAnswers: Record<string, ReadyAnswers>;
};

async function readReadyAnswers(stepIds: readonly string[]): Promise<Record<string, ReadyAnswers>> {
  const answers = await db.query.tutorSharedAnswers.findMany({
    where: { stepId: { in: [...stepIds] } },
  });

  const byStep = Map.groupBy(answers, (answer) => answer.stepId);

  return Object.fromEntries(
    [...byStep].map(([stepId, ready]) => [
      stepId,
      Object.fromEntries(ready.map(({ answer, suggestion }) => [suggestion, answer])),
    ]),
  );
}

type LoadedLesson = NonNullable<Awaited<ReturnType<typeof getLoadedPlayableLesson>>>;

/**
 * A lesson as its learners play it, for whoever may already read it: nothing is saved. Null when it isn't
 * written. `reader` only fixes the order of its choices, and is the same one its answers are checked with.
 */
export async function toLessonPreview({
  loaded,
  reader,
}: {
  loaded: LoadedLesson;
  reader: string;
}): Promise<LessonPreview | null> {
  if (loaded.result.status !== "ready") {
    return null;
  }

  const { lesson } = loaded.result;

  return {
    lesson: {
      ...lesson,
      steps: showLessonSteps({
        lesson: { ...lesson, visibility: loaded.access.visibility },
        seed: lessonSeed(reader, lesson.id, null),
        steps: lesson.steps,
      }),
    },
    readyAnswers: await readReadyAnswers(lesson.steps.map((step) => step.id)),
  };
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

  const actor = await getCompanyReader(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const loaded = isUuid(lessonId) ? await getLoadedPlayableLesson(lessonId.toLowerCase()) : null;

  if (
    !loaded ||
    loaded.access.organizationId !== actor.organizationId ||
    loaded.access.ownerId !== null
  ) {
    return { status: "notFound" };
  }

  const preview = await toLessonPreview({ loaded, reader: actor.userId });
  return preview ? { preview, status: "ready" } : { status: "notFound" };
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
 * Grades an answer by code alone, in one of the lessons whoever asks may read, and saves nothing. Words only a
 * model could judge come back unchecked, unless they're a wrong answer the lesson already explains or another
 * number.
 */
export async function checkByCode({
  input,
  lesson: readable,
  reader,
}: {
  input: unknown;
  lesson: Filter<"lessons">;
  reader: string;
}): Promise<PreviewCheck> {
  const parsed = previewAnswerSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { answer, stepId } = parsed.data;

  // Any version: the lesson may have been published again while they were in it.
  const row = await db.query.steps.findFirst({
    where: { id: stepId, lesson: readable, staged: false },
    with: { ...playableStepInclude.with, lesson: true },
  });

  if (!row) {
    return { status: "notFound" };
  }

  const { lesson } = row;
  const [loaded] = await loadPlayableSteps({ lesson, rows: [row] });

  if (!loaded) {
    return { status: "invalid" };
  }

  const step = assignScene({
    language: lesson.language,
    seed: `${lessonSeed(reader, lesson.id, null)}:${stepId}`,
    step: loaded,
  });

  const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false });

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

/** Grades an answer given while trying a lesson for somebody on its team, and saves nothing. */
export async function checkPreviewAnswer({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PreviewCheck> {
  const actor = await getCompanyEditor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  return checkByCode({
    input,
    lesson: { organizationId: actor.organizationId, ownerId: { isNull: true } },
    reader: actor.userId,
  });
}
