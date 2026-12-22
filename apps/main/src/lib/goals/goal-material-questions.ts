"use client";

import { type MaterialQuestionAnswer } from "@zoonk/core/library/sources/material-question-contract";
import { received } from "@zoonk/learn/_components/help-limit-notice";
import { type MaterialQuestionOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { type getUsageRefusal } from "@zoonk/player/questions/lesson-question-refusal";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { isJsonObject } from "@zoonk/utils/json";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

function isAnswer(body: unknown): body is MaterialQuestionAnswer {
  return isJsonObject(body) && typeof body.answer === "string" && Array.isArray(body.citations);
}

async function toOutcome({
  readRefusal,
  response,
}: {
  readRefusal: typeof getUsageRefusal | undefined;
  response: Response;
}): Promise<MaterialQuestionOutcome> {
  const body: unknown = await response.json().catch(() => null);

  if (response.ok && isAnswer(body)) {
    return { answer: body, status: "answered" };
  }

  if (response.status === httpStatus.conflict) {
    return { status: "reading" };
  }

  const refusal = readRefusal?.(body);

  if (refusal?.kind === "slowDown") {
    return { status: "slowDown" };
  }

  // A guest's tutor answers need an account.
  if (refusal?.kind === "usageLimit" && refusal.tier !== "guest") {
    const { availableAt, period, tier } = refusal;
    return received({ availableAt, period, status: "limitReached", tier });
  }

  return response.status === HTTP_UNAUTHORIZED || response.status === HTTP_FORBIDDEN || refusal
    ? { status: "signInRequired" }
    : { status: "failed" };
}

export async function askMaterialQuestion(input: {
  language: string;
  question: string;
  sourceIds: string[];
}): Promise<MaterialQuestionOutcome> {
  const [response, { data: refusals }] = await Promise.all([
    postFromBrowser({ body: input, path: "/v1/material-questions" }),
    safeAsync(() => import("@zoonk/player/questions/lesson-question-refusal")),
  ]);

  return response
    ? toOutcome({ readRefusal: refusals?.getUsageRefusal, response })
    : { status: "failed" };
}
