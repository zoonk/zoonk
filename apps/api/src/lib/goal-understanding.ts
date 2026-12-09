import "server-only";
import { isRunActive } from "@/workflows/_shared/run-activity";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  getGoalUnderstandingToken,
  goalUnderstandingWorkflow,
} from "@/workflows/onboarding/goal-understanding-workflow";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import {
  getOnboardingDraft,
  getPathOnboardingDraft,
} from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import { recordUnderstandingRun } from "@zoonk/core/view-models/onboarding/goal-understanding-run";
import { type pathOnboardingDraftViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import {
  type GoalUnderstandingRunResult,
  prepareGoalUnderstandingRun,
} from "@zoonk/core/view-models/onboarding/prepare-goal-understanding-run";
import { type z } from "zod";

type PathDraft = z.infer<typeof pathOnboardingDraftViewSchema>;

type DraftRun =
  | Exclude<GoalUnderstandingRunResult, { draft: unknown }>
  | { draft: PathDraft; status: "reading" | "understood" };

async function isUnderstandingRunning(draft: PathDraft): Promise<boolean> {
  return (
    draft.status === "understanding" &&
    draft.generationId !== null &&
    (await isRunActive(draft.generationId))
  );
}

/** Saved on the draft right away, so a second start in the meantime follows it. */
export async function startUnderstandingRun(draft: PathDraft): Promise<PathDraft> {
  const runId = await startOnce(
    goalUnderstandingWorkflow,
    [{ draftId: draft.id, platform: await getRequestPlatform() }],
    getGoalUnderstandingToken(draft.id),
  );

  await recordUnderstandingRun({ draftId: draft.id, runId });

  return { ...draft, generationId: runId };
}

/** Follows the run still reading a saved draft, or reads it again as a retry does. */
export async function runSavedDraft(draft: PathDraft): Promise<DraftRun> {
  if (await isUnderstandingRunning(draft)) {
    return { draft, status: "reading" };
  }

  const prepared = await prepareGoalUnderstandingRun({ draftId: draft.id });

  if (!("draft" in prepared)) {
    return prepared;
  }

  const latest = await getPathOnboardingDraft({ draftId: draft.id });

  if (latest.status !== "ready") {
    return latest;
  }

  return prepared.status === "understood"
    ? { draft: latest.draft, status: "understood" }
    : { draft: await startUnderstandingRun(latest.draft), status: "reading" };
}

export function getUnderstandingLocation(draftId: string): string {
  return `/v1/goal-understandings/${encodeURIComponent(draftId)}`;
}

export async function readDraftResponse(draft: PathDraft) {
  if (draft.understanding?.status !== "goals") {
    return draft;
  }

  const saved = await getOnboardingDraft({ draftId: draft.id });
  const legacy = saved.status === "ready" ? saved.draft.understanding : null;

  if (legacy?.status !== "goals") {
    return draft;
  }

  return { ...draft, understanding: { ...draft.understanding, schedule: legacy.schedule } };
}
