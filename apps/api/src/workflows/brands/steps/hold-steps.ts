import { holdAnswerWork } from "@zoonk/core/brands/billing/hold-answer-work";
import { holdApprovedRewrite } from "@zoonk/core/brands/billing/hold-approved-rewrite";
import { holdBoundedCompanyWork } from "@zoonk/core/brands/billing/hold-company-work";
import { holdFixMedia } from "@zoonk/core/brands/billing/hold-fix-media";
import { holdLessonUpkeep } from "@zoonk/core/brands/billing/hold-lesson-upkeep";
import { holdLessonWriting } from "@zoonk/core/brands/billing/hold-lesson-writing";
import { findHold, settleHold } from "@zoonk/core/brands/billing/holds";
import { findRequestHold } from "@zoonk/core/brands/problems/find-request-hold";
import { findMapHold } from "@zoonk/core/entitlements/find-map-hold";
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

/** The same for a map of a chapter anybody can open, whose hold belongs to whoever asked for it. */
export async function findMapHoldStep({
  chapterId,
  userId,
}: {
  chapterId: string;
  userId?: string;
}): Promise<string | null> {
  "use step";

  return findMapHold({ chapterId, userId });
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

export async function settleHoldStep(holdId: string): Promise<void> {
  "use step";

  await settleHold(holdId);
}
