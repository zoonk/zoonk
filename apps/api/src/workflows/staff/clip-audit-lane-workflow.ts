import { claimRunToken } from "@/workflows/_shared/run-token";
import { start } from "workflow/api";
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
      let listened = true;

      while (listened) {
        // oxlint-disable-next-line no-await-in-loop -- One check per step, then this clip's next one.
        listened = await auditClipStep(item);
      }
    } catch {
      // oxlint-disable-next-line no-await-in-loop -- Release this lane's clip after step retries.
      await failClipStep(item);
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
