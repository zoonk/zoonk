import { claimRunToken } from "@/workflows/_shared/run-token";
import { start } from "workflow/api";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { auditClipStep, claimClipStep, endAuditStep, failClipStep } from "./steps/clip-audit-steps";

type Lane = { jobId: string; lane: number };

const CLIPS_PER_RUN = 250;

async function auditBatch(input: Lane): Promise<boolean> {
  "use workflow";

  using claim = await claimRunToken(`clip-audit:${input.jobId}:batch:${input.lane}`);

  if (claim.conflict) {
    throw new Error("This lane is already checking clips.");
  }

  for (let checked = 0; checked < CLIPS_PER_RUN; checked += 1) {
    // oxlint-disable-next-line no-await-in-loop -- A lane claims one clip at a time.
    const targetId = await claimClipStep(input);

    if (!targetId) {
      return false;
    }

    const item = { jobId: input.jobId, targetId };

    try {
      // oxlint-disable-next-line no-await-in-loop -- A lane checks one clip at a time.
      const needsReading = await auditClipStep(item, "added");

      if (needsReading) {
        // oxlint-disable-next-line no-await-in-loop -- The reading runs in its own step.
        await auditClipStep(item, "reading");
      }
    } catch (error) {
      // oxlint-disable-next-line no-await-in-loop -- Release this lane's clip after step retries.
      await Promise.all([
        failClipStep(item),
        reportFromWorkflow("Auditing a clip failed", { error }),
      ]);
    }
  }

  return true;
}

export async function clipAuditLane(input: Lane): Promise<void> {
  "use workflow";

  let more = true;

  while (more) {
    // oxlint-disable-next-line no-await-in-loop -- Give each batch its own bounded event log.
    const batch = await start(auditBatch, [input]);
    // oxlint-disable-next-line no-await-in-loop -- Each lane runs only one batch at a time.
    more = await batch.returnValue;
  }

  await endAuditStep(input.jobId);
}
