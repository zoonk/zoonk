"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { readRefusedLimit } from "@/lib/api/refused-limit";
import { logRefusedInput } from "@/lib/refused-input";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type StudyBlockOpening } from "@zoonk/core/sessions/block-opening-contract";
import { deferMock } from "@zoonk/core/stops/defer-mock";
import { type GoalNext, goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { skipStop } from "@zoonk/core/stops/skip-stop";
import {
  type DeferMockInput,
  type SkipStopInput,
  type SkipStopResult,
  type StartStopInput,
  deferMockBodySchema,
  prepareGoalNextBodySchema,
  skipStopBodySchema,
  startStopBodySchema,
  startedStopSchema,
} from "@zoonk/core/stops/stop-action-contract";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const ACCEPTED = 202;
const EXAM_CHOICE_REQUIRED = "EXAM_CHOICE_REQUIRED";
const QUESTIONS_NEEDED = "QUESTIONS_NEEDED";

const goalIdSchema = z.object({ goalId: uuidSchema() });

const writingSchema = z.object({
  generationId: z.string().nullable(),
  kind: z.enum(["essay", "lesson", "mock", "questions"]),
});

export type StopWritingKind = z.infer<typeof writingSchema>["kind"];

export type StopStartOutcome =
  | { generationId: string | null; kind: StopWritingKind; status: "writing" }
  | { limit: LessonLimit; status: "refused" }
  | { next: GoalNext; opening: StudyBlockOpening; status: "started" }
  | { next: GoalNext; status: "changed" }
  | { status: "failed" | "needsChoice" | "plusRequired" | "questionsNeeded" | "setAside" };

type Response = Awaited<ReturnType<typeof postAsLearner>>;

function readRefusal({ json, status }: Response): StopStartOutcome {
  const code = getString(isJsonObject(json) ? json.error : null, "code");

  if (code === LESSON_PLAYER_ERROR_CODES.plusRequired) {
    return { status: "plusRequired" };
  }

  if (code === LESSON_PLAYER_ERROR_CODES.lessonSetAside) {
    return { status: "setAside" };
  }

  if (code === EXAM_CHOICE_REQUIRED) {
    return { status: "needsChoice" };
  }

  if (code === QUESTIONS_NEEDED) {
    return { status: "questionsNeeded" };
  }

  const limit = status === null ? null : readRefusedLimit({ body: json, status });
  return limit ? { limit, status: "refused" } : { status: "failed" };
}

/** Through the API, which starts writing a stop that isn't written yet. */
export async function startStopAction(input: StartStopInput): Promise<StopStartOutcome> {
  const { goalId, ...fields } = input;
  const body = startStopBodySchema.safeParse(fields);

  if (!body.success || !goalIdSchema.safeParse({ goalId }).success) {
    await logRefusedInput("startStopAction", body.error);
    return { status: "failed" };
  }

  const response = await postAsLearner({ body: body.data, path: `/v1/goals/${goalId}/stops` });

  if (!response.ok) {
    return readRefusal(response);
  }

  if (response.status === ACCEPTED) {
    const writing = writingSchema.safeParse(response.json);
    return writing.success ? { ...writing.data, status: "writing" } : { status: "failed" };
  }

  return startedStopSchema.safeParse(response.json).data ?? { status: "failed" };
}

/** Asks for what comes next to be prepared. Null when the ask didn't get through. */
export async function prepareGoalNextAction({
  goalId,
  timeZone,
}: {
  goalId: string;
  timeZone: string;
}): Promise<GoalNext | null> {
  const body = prepareGoalNextBodySchema.safeParse({ timeZone });

  if (!body.success || !goalIdSchema.safeParse({ goalId }).success) {
    await logRefusedInput("prepareGoalNextAction", body.error);
    return null;
  }

  const response = await postAsLearner({
    body: body.data,
    path: `/v1/goals/${goalId}/next/preparations`,
  });

  if (!response.ok) {
    return null;
  }

  return response.status === ACCEPTED
    ? { datedMock: null, mistakes: null, stage: null, status: "preparing", writing: true }
    : (goalNextSchema.safeParse(response.json).data ?? null);
}

export async function deferMockAction({ goalId, ...fields }: DeferMockInput) {
  const body = deferMockBodySchema.safeParse(fields);

  if (!body.success || !goalIdSchema.safeParse({ goalId }).success) {
    await logRefusedInput("deferMockAction", body.error);
    return null;
  }

  const result = await deferMock({ ...body.data, goalId });
  return result.status === "ready" ? result.next : null;
}

export async function skipStopAction(
  input: SkipStopInput,
): Promise<Extract<SkipStopResult, { next: GoalNext }> | null> {
  const { goalId, ...fields } = input;
  const body = skipStopBodySchema.safeParse(fields);

  if (!body.success || !goalIdSchema.safeParse({ goalId }).success) {
    await logRefusedInput("skipStopAction", body.error);
    return null;
  }

  const { data: result, error } = await safeAsync(() => skipStop({ ...body.data, goalId }));

  if (error) {
    reportFailure("Failed to skip a stop", { error, key: "skipStopAction" });
    return null;
  }

  return "next" in result ? result : null;
}
