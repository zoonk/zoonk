import { startOnce } from "@/workflows/_shared/run-token";
import { clipAuditLane } from "@/workflows/staff/clip-audit-lane-workflow";
import { listClipAuditLanes } from "@zoonk/core/staff/clip-audit-jobs";

export async function runClipAuditLanes(jobId: string) {
  const lanes = await listClipAuditLanes(jobId);

  await Promise.all(
    lanes.map((lane) =>
      startOnce(clipAuditLane, [{ jobId, lane }], `clip-audit:${jobId}:lane:${lane}`),
    ),
  );
}
