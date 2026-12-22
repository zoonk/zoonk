"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type UploadAnswer } from "@zoonk/learn/research/upload-request-card";
import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { readSentOnboardingMissions } from "../onboarding-missions/read-sent-missions";

export type UploadRequestAnswer = {
  onboardingMissions: OnboardingMissionsView | null;
  outcome: UploadAnswer;
};

export async function answerUploadRequest({
  goalId,
  sourceIds,
}: {
  goalId: string;
  sourceIds: string[];
}): Promise<UploadRequestAnswer> {
  const response = await postFromBrowser({ body: { goalId, sourceIds }, path: "/v1/research" });

  if (!response) {
    return { onboardingMissions: null, outcome: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);

  if (response.ok) {
    return { onboardingMissions: await readSentOnboardingMissions(body), outcome: "answered" };
  }

  const code = getString(isJsonObject(body) ? body.error : null, "code");

  if (code === "UPLOAD_UNREADABLE") {
    return { onboardingMissions: null, outcome: "unreadable" };
  }

  return {
    onboardingMissions: null,
    outcome: code === "UPLOAD_ALREADY_READ" ? "alreadyRead" : "failed",
  };
}
