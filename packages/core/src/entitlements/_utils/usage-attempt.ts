import { randomUUID } from "node:crypto";
import { type UsageRecord } from "@zoonk/db";

/** Retrying a partial answer spends again but does not use a second tutor message. */
function retriesPaidMessage(existing: UsageRecord | undefined, revision?: number) {
  return (
    existing?.kind === "tutorMessage" &&
    revision !== undefined &&
    revision > 1 &&
    revision !== existing.tutorRevision
  );
}

/**
 * Whether the claim pays again for a use the learner already has. A lesson that has to be written
 * again (`rewritten`, its start) spends but uses no second start, on the lesson's own hold. An
 * outline or a map is claimed only when there's none and none on its way, so the last one failed.
 */
export function readAttempt({
  existing,
  generated,
  spendOnly,
  targetId,
  tutorRevision,
}: {
  existing: UsageRecord | undefined;
  generated: boolean;
  spendOnly?: boolean;
  targetId: string;
  tutorRevision?: number;
}) {
  if (existing?.kind === "lessonStart" && generated && !existing.generated) {
    return { holdTarget: targetId, recordTarget: randomUUID(), retry: true, rewritten: existing };
  }

  if (existing?.kind === "outline" || existing?.kind === "mindMap") {
    return { holdTarget: targetId, recordTarget: randomUUID(), retry: true };
  }

  if (spendOnly && !existing) {
    return { holdTarget: targetId, recordTarget: targetId, retry: true };
  }

  const retry = retriesPaidMessage(existing, tutorRevision);
  const recordTarget = retry ? randomUUID() : targetId;
  return { holdTarget: recordTarget, recordTarget, retry };
}
