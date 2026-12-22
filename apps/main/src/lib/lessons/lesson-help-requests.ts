"use client";

import { activityHintSchema } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { getFromBrowser, postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { readRefusedLimit } from "@zoonk/learner-web/lib/api/refused-limit";
import {
  type AnswerExplanationOutcome,
  type ExampleLine,
  type LessonPlayerAdapters,
} from "@zoonk/player/lesson/lesson-player-types";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";

async function readBody(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

async function readExampleLine(response: Response | null): Promise<ExampleLine | null> {
  if (!response?.ok) {
    return null;
  }

  const body = await readBody(response);

  return isJsonObject(body) ? { line: getString(body, "line") } : null;
}

/** Reads an already-written personal example without starting AI work. */
export async function getExampleLine({ stepId }: { stepId: string }): Promise<ExampleLine | null> {
  return readExampleLine(
    await getFromBrowser(`/v1/me/example-lines/${encodeURIComponent(stepId)}`),
  );
}

/** The player asks after the learner's first action in the lesson, never as it opens. */
export async function requestExampleLine({
  stepId,
}: {
  stepId: string;
}): Promise<ExampleLine | null> {
  return readExampleLine(
    await postFromBrowser({ path: `/v1/me/example-lines/${encodeURIComponent(stepId)}` }),
  );
}

/** From the browser, so it never holds up the lesson's answers while the explanation is written. */
export async function requestAnswerExplanation({
  answer,
  stepId,
}: {
  answer: string;
  stepId: string;
}): Promise<AnswerExplanationOutcome> {
  const response = await postFromBrowser({
    body: { answer },
    path: `/v1/steps/${encodeURIComponent(stepId)}/answer-explanations`,
  });

  if (!response) {
    return { status: "failed" };
  }

  const body = await readBody(response);
  const explanation = response.ok ? getString(body, "explanation") : null;

  if (explanation) {
    return { explanation, status: "explained" };
  }

  return readRefusedLimit({ body, status: response.status }) ?? { status: "failed" };
}

export const requestActivityHint: NonNullable<LessonPlayerAdapters["hint"]> = async ({
  stepId,
  ...input
}) => {
  const response = await postFromBrowser({
    body: input,
    path: `/v1/steps/${encodeURIComponent(stepId)}/hints`,
  });

  if (!response) {
    return { status: "failed" };
  }

  if (response.status === httpStatus.conflict) {
    return { status: "alreadyAsked" };
  }

  const body = await readBody(response);

  if (!response.ok) {
    return readRefusedLimit({ body, status: response.status }) ?? { status: "failed" };
  }

  const hint = activityHintSchema.safeParse(body);
  return hint.success ? { ...hint.data, status: "hinted" } : { status: "failed" };
};
