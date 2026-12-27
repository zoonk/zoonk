"use server";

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
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { postAsLearner } from "../api/learner-api";
import { readRefusedLimit } from "../api/refused-limit";
import { logRefusedInput } from "../refused-input";

const EXAM_CHOICE_REQUIRED = "EXAM_CHOICE_REQUIRED";
const QUESTIONS_NEEDED = "QUESTIONS_NEEDED";

const goal = { goalId: uuidSchema() };
const startSchema = startStopBodySchema.extend(goal);
const prepareSchema = prepareGoalNextBodySchema.extend(goal);
const deferSchema = deferMockBodySchema.extend(goal);
const skipSchema = skipStopBodySchema.extend(goal);

const writingSchema = z.object({
  generationId: z.string().nullable(),
  kind: z.enum(["essay", "lesson", "mock", "questions"]),
});

export type StopWritingKind = z.infer<typeof writingSchema>["kind"];

export type StopStartOutcome =
  | { generationId: string | null; kind: StopWritingKind; status: "writing" }
  | { limit: LessonLimit; status: "refused" }
  | { opening: StudyBlockOpening; status: "started" }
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
export async function startStopAction(input: Unchecked<StartStopInput>): Promise<StopStartOutcome> {
  const parsed = startSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("startStopAction", parsed.error);
    return { status: "failed" };
  }

  const { goalId, ...body } = parsed.data;
  const response = await postAsLearner({ body, path: `/v1/goals/${goalId}/stops?view=opening` });

  if (!response.ok) {
    return readRefusal(response);
  }

  if (response.status === httpStatus.accepted) {
    const writing = writingSchema.safeParse(response.json);
    return writing.success ? { ...writing.data, status: "writing" } : { status: "failed" };
  }

  const { data: started } = startedStopSchema.safeParse(response.json);

  if (!started) {
    return { status: "failed" };
  }

  // During a release the API can still be the one before `view`, which answers `started`.
  return started.status === "changed" ? started : { opening: started.opening, status: "started" };
}

/** Asks for what comes next to be prepared. Null when the ask didn't get through. */
export async function prepareGoalNextAction(
  input: Unchecked<{ goalId: string; timeZone: string }>,
): Promise<GoalNext | null> {
  const parsed = prepareSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("prepareGoalNextAction", parsed.error);
    return null;
  }

  const { goalId, ...body } = parsed.data;

  const response = await postAsLearner({ body, path: `/v1/goals/${goalId}/next/preparations` });

  if (!response.ok) {
    return null;
  }

  return response.status === httpStatus.accepted
    ? { datedMock: null, mistakes: null, stage: null, status: "preparing", writing: true }
    : (goalNextSchema.safeParse(response.json).data ?? null);
}

export async function deferMockAction(input: Unchecked<DeferMockInput>) {
  const parsed = deferSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("deferMockAction", parsed.error);
    return null;
  }

  const result = await deferMock(parsed.data);
  return result.status === "ready" ? result.next : null;
}

export async function skipStopAction(
  input: Unchecked<SkipStopInput>,
): Promise<Extract<SkipStopResult, { next: GoalNext }> | null> {
  const parsed = skipSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("skipStopAction", parsed.error);
    return null;
  }

  const { data: result, error } = await safeAsync(() => skipStop(parsed.data));

  if (error) {
    reportFailure("Failed to skip a stop", { error, key: "skipStopAction" });
    return null;
  }

  return "next" in result ? result : null;
}
