import { holdCompanyWork } from "@zoonk/core/brands/billing/hold-company-work";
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

export async function holdCompanyWorkStep(
  input: Parameters<typeof holdCompanyWork>[0],
): Promise<string | null> {
  "use step";

  return holdCompanyWork(input);
}

export async function settleHoldStep(holdId: string): Promise<void> {
  "use step";

  await settleHold(holdId);
}
