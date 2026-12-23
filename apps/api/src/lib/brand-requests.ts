import "server-only";
import { startFirstStop } from "@/workflows/brands/problems/first-stop-workflow";
import { startAnswer } from "@/workflows/brands/problems/start-answer";
import { startBrandRequestRun } from "@/workflows/brands/problems/start-brand-request-run";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { findRequestAnswer } from "@zoonk/core/brands/problems/get-brand-request";
import { type StartBrandPlanResult } from "@zoonk/core/brands/problems/start-brand-plan";
import { recordRequestRun } from "@zoonk/core/brands/problems/understand-request";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { createErrorResponse, httpStatus } from "./api-errors";
import { prepareGoals } from "./goal-content";

/** Saved on the request right away, so its screen follows the run at once. */
export async function readBrandRequest(request: BrandRequestView): Promise<BrandRequestView> {
  const generationId = await startBrandRequestRun(request.id);
  await recordRequestRun({ draftId: request.id, runId: generationId });
  return { ...request, generationId };
}

/** A head start on naming a suggested problem's lessons; starting its plan starts it again. */
export async function answerAhead(request: BrandRequestView): Promise<void> {
  const target = await findRequestAnswer(request.id);
  const { error } = await safeAsync(async () => target && startAnswer({ target }));

  if (error) {
    reportFailure("Naming a suggested problem's lessons didn't start", { error });
  }
}

/** Answered wherever a company's plan starts, until the person accepts what the company sees. */
export function companyConsentNeeded(brandSlug: string) {
  return createErrorResponse({
    code: "CONSENT_NEEDED",
    details: { brandSlug },
    message: "The person hasn't accepted what this company sees about them",
    status: httpStatus.conflict,
  });
}

type StartedPlan = Extract<StartBrandPlanResult, { goal: unknown }>;

export async function prepareBrandPlan({
  plan: { goal, status, userId },
  requestId,
}: {
  plan: StartedPlan;
  requestId: string;
}): Promise<{ generationId: string | null; goalId: string }> {
  const { generations } = await prepareGoals([goal]);

  if (status === "existing") {
    const { error } = await safeAsync(async () =>
      startFirstStop({
        analytics: { distinctId: userId, goalId: goal.id, platform: await getRequestPlatform() },
        goalId: goal.id,
        requestId,
      }),
    );

    if (error) {
      reportFailure("A plan's new opening didn't start", { error, tags: { "goal.id": goal.id } });
    }
  }

  return { generationId: generations[0]?.generationId ?? null, goalId: goal.id };
}
