import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type FreshnessCheck,
  type FreshnessStopReason,
  type FreshnessTarget,
  type SourceChange,
} from "@zoonk/core/library/exams/check-freshness";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { getWorkflowMetadata } from "workflow";
import { readProductReleases } from "../products/product-releases";
import { toResearchAnalytics } from "../research/_utils/research-analytics";
import { lookUpExamDays } from "../research/exam-days";
import { lookUpSource } from "../research/look-up-source";
import { readExamBlueprint } from "../research/read-exam-blueprint";
import { findAndStoreSources } from "../research/research-sources";
import { lookUpExamPay } from "../research/steps/exam-pay-step";
import { planSharedExamSearchStep } from "../research/steps/plan-research-step";
import { checkFreshnessStep } from "./steps/check-freshness-step";
import { loadBlueprintIdentityStep } from "./steps/load-blueprint-identity-step";
import { loadBlueprintNoticeStep } from "./steps/load-blueprint-notice-step";
import {
  recordFailedSourceNoticeStep,
  recordSourceNoticeStep,
} from "./steps/record-source-notice-step";

export type FreshnessRunResult =
  | { reason: FreshnessStopReason; status: "stopped" }
  | { nextCheckAt: string; status: "checked" };

type ScheduledCheck = Extract<FreshnessCheck, { status: "scheduled" }>;

async function searchNextNotice({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}): Promise<void> {
  const identity = await loadBlueprintIdentityStep(examBlueprintId);

  if (!identity) {
    return;
  }

  const plan = await planSharedExamSearchStep({
    analytics,
    edition: "next",
    identity,
    wait: "later",
  });

  const { board, notDownloaded, sourceIds } = await findAndStoreSources({
    analytics,
    plan,
    requireOfficial: true,
    serviceTier: chooseServiceTier({ wait: "later" }),
    topic: "exam",
  });

  await readExamBlueprint({
    analytics,
    background: true,
    board,
    identity,
    isNew: false,
    notDownloaded,
    sourceIds,
  });
}

async function recordSourceNotice({
  analytics,
  change,
}: {
  analytics: ResearchAnalytics;
  change: SourceChange;
}): Promise<void> {
  try {
    await recordSourceNoticeStep({ analytics, change });
  } catch (error) {
    await recordFailedSourceNoticeStep(change);
    throw error;
  }
}

async function applyChanges({
  analytics,
  check,
}: {
  analytics: ResearchAnalytics;
  check: ScheduledCheck;
}): Promise<void> {
  if (check.nextNotice) {
    await searchNextNotice({ analytics, examBlueprintId: check.nextNotice.examBlueprintId });
  }

  if (check.blueprintUpdate) {
    const notice = await loadBlueprintNoticeStep(check.blueprintUpdate.examBlueprintId);

    if (notice) {
      await readExamBlueprint({
        analytics,
        background: true,
        identity: notice.identity,
        isNew: false,
        sourceIds: notice.sourceIds,
      });
    }
  }

  if (check.sourceChange) {
    await recordSourceNotice({ analytics, change: check.sourceChange });
  }

  if (check.editionCheck) {
    await lookUpSource({ isPrivate: false, source: check.editionCheck });
  }

  if (check.releasesUpdate) {
    await Promise.all(
      check.releasesUpdate.productIds.map((productId) =>
        readProductReleases({
          analytics,
          productId,
          release: null,
          serviceTier: chooseServiceTier({ wait: "later" }),
        }),
      ),
    );
  }

  if (check.examDays) {
    await lookUpExamDays({
      analytics,
      examBlueprintId: check.examDays.examBlueprintId,
      weekly: true,
    });
  }
}

export async function freshnessWorkflow(target: FreshnessTarget): Promise<FreshnessRunResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const check = await checkFreshnessStep(target);

  if (check.status === "stopped") {
    return { reason: check.reason, status: "stopped" };
  }

  const analytics = toResearchAnalytics({ goal: null, runId: workflowRunId });
  await applyChanges({ analytics, check });

  // After the changes, since a notice they read again is the one whose pay counts.
  if (target.kind === "exam") {
    await lookUpExamPay({ analytics, examBlueprintId: target.examBlueprintId });
  }

  return { nextCheckAt: check.nextCheckAt, status: "checked" };
}
