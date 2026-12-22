import { type CompanyAsk, holdAnswerWork } from "@zoonk/core/brands/billing/hold-answer-work";
import { holdApprovedRewrite } from "@zoonk/core/brands/billing/hold-approved-rewrite";
import { holdBoundedCompanyWork } from "@zoonk/core/brands/billing/hold-company-work";
import { holdFixMedia } from "@zoonk/core/brands/billing/hold-fix-media";
import { holdLessonUpkeep } from "@zoonk/core/brands/billing/hold-lesson-upkeep";
import { holdLessonWriting } from "@zoonk/core/brands/billing/hold-lesson-writing";
import { holdRequestWork } from "@zoonk/core/brands/billing/hold-request-work";
import { findHold, settleHold } from "@zoonk/core/brands/billing/holds";
import { type ContentAnalytics } from "../../_shared/content-analytics";

type HeldWork = Parameters<typeof findHold>[0]["work"];

export async function holdLessonWritingStep({
  analytics,
  goalId,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  goalId?: string;
  lessonId: string;
}): Promise<string | null> {
  "use step";

  return holdLessonWriting({
    goalId: goalId ?? analytics?.goalId,
    lessonId,
    userId: analytics?.distinctId,
  });
}

/** What a request set aside for this work when it admitted it, for the run's calls to carry. */
export async function findHoldStep(id: string, work: HeldWork): Promise<string | null> {
  "use step";

  const hold = await findHold({ id, work });
  return hold?.id ?? null;
}

export async function holdRequestWorkStep(requestId: string): Promise<string | null> {
  "use step";

  return holdRequestWork(requestId);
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

export async function holdAnswerWorkStep(asked: CompanyAsk) {
  "use step";

  return holdAnswerWork(asked);
}

export async function settleHoldStep(holdId: string): Promise<void> {
  "use step";

  await settleHold(holdId);
}
