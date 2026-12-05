import {
  auditClaimedClip,
  claimNextStaffJobItem,
  endStaffJob,
  failClipAuditItem,
} from "@zoonk/core/staff/audit-clips";

export async function claimClipStep(input: { jobId: string; lane: number }) {
  "use step";

  return claimNextStaffJobItem(input);
}

export async function auditClipStep(
  item: { jobId: string; targetId: string },
  check: "added" | "reading",
) {
  "use step";

  return auditClaimedClip(item, check);
}

export async function failClipStep(item: { jobId: string; targetId: string }) {
  "use step";

  await failClipAuditItem(item);
}

export async function endAuditStep(jobId: string) {
  "use step";

  await endStaffJob(jobId);
}
