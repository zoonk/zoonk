import { giveBackUnused, settleHold } from "@zoonk/core/brands/billing/charges";
import { holdAnswerWork } from "@zoonk/core/brands/billing/hold-answer-work";
import { holdApprovedRewrite } from "@zoonk/core/brands/billing/hold-approved-rewrite";
import { holdBoundedCompanyWork } from "@zoonk/core/brands/billing/hold-company-work";
import { holdFixMedia } from "@zoonk/core/brands/billing/hold-fix-media";
import { holdLessonUpkeep } from "@zoonk/core/brands/billing/hold-lesson-upkeep";
import { holdLessonWriting } from "@zoonk/core/brands/billing/hold-lesson-writing";
import { openGoalHold } from "@zoonk/core/brands/billing/waiting-hold";
import { findRequestHold } from "@zoonk/core/brands/problems/find-request-hold";
import { type ContentAnalytics } from "../../_shared/content-analytics";

export async function holdLessonWritingStep({
  analytics,
  goalId,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  /** The plan it's written ahead for. */
  goalId?: string;
  lessonId: string;
}): Promise<string | null> {
  "use step";

  return holdLessonWriting({
    goalId: goalId ?? analytics?.goalId,
    isAhead: goalId !== undefined,
    lessonId,
    userId: analytics?.distinctId,
  });
}

/** What a goal's company set aside for it when it admitted it, for the run's calls to carry. */
export async function openGoalHoldStep(input: Parameters<typeof openGoalHold>[0]) {
  "use step";

  return openGoalHold(input);
}

export async function findRequestHoldStep(requestId: string): Promise<string | null> {
  "use step";

  return findRequestHold(requestId);
}

export async function holdPageWorkStep(
  input: Parameters<typeof holdBoundedCompanyWork>[0],
): Promise<string | null> {
  "use step";

  return holdBoundedCompanyWork(input);
}

export async function holdLessonUpkeepStep(input: Parameters<typeof holdLessonUpkeep>[0]) {
  "use step";

  return holdLessonUpkeep(input);
}

export async function holdApprovedRewriteStep(input: Parameters<typeof holdApprovedRewrite>[0]) {
  "use step";

  return holdApprovedRewrite(input);
}

export async function holdFixMediaStep(fixId: string) {
  "use step";

  return holdFixMedia(fixId);
}

export async function holdAnswerWorkStep(courseId: string) {
  "use step";

  return holdAnswerWork(courseId);
}

/** For whoever set money aside for a run that may never have used it, since another one was doing its work already. */
export async function giveBackUnusedStep(holdId: string): Promise<void> {
  "use step";

  await giveBackUnused(holdId);
}

/** `isMade`: what was asked is there. Without it, a company of Teams pays nothing for the run. */
export async function settleHoldStep(holdId: string, outcome?: { isMade: boolean }): Promise<void> {
  "use step";

  await settleHold(holdId, outcome);
}
