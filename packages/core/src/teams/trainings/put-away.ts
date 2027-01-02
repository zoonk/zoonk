import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { giveOut } from "../giving/give-out";
import { isNamedOnly, readBrief } from "./brief";
import { lockTraining } from "./lock-training";

/**
 * The one way a course leaves a company's list, whoever takes it off and from wherever. It leaves whoever
 * hasn't started, and whoever has finishes. Its proofs stay.
 */
export async function putAway(
  tx: TransactionClient,
  {
    now,
    organizationId,
    trainingId,
    userId,
  }: { now: Date; organizationId: string; trainingId: string; userId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const stopped = await db
    .update(tables.teamsAssignments)
    .set({ stoppedAt: now })
    .where(matching.teamsAssignments({ stoppedAt: { isNull: true }, trainingId }))
    .returning();

  await db
    .update(tables.teamsTrainings)
    .set({ isOpen: false, state: "retired" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  // One after another, since two of them can hold the same people.
  await stopped.reduce<Promise<unknown>>(async (earlier, { id: assignmentId }) => {
    await earlier;
    return giveOut(tx, { assignmentId, now, organizationId, userId });
  }, Promise.resolve());
}

/** What leaves a draft with nothing but names: asking for it, and having them named again. */
const ONLY_ASKED: ReadonlySet<string> = new Set(["startCourse", "writeWhatFailed"]);

/**
 * Whoever asked for a course and took one of ours in its place is done with the draft. It goes only while all there is
 * of it are names: one somebody had written, changed, brought a document to or asked for as a colleague stays.
 */
export async function putAwayNames(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personId,
    trainingId,
    userId,
  }: { now: Date; organizationId: string; personId: string; trainingId: string; userId: string },
): Promise<void> {
  const draft = await lockTraining(tx, { organizationId, trainingId });
  const brief = readBrief(draft?.brief);

  if (draft?.state !== "draft" || !isNamedOnly(brief) || brief.documentIds.length > 0) {
    return;
  }

  const done = await systemDb(tx, organizationId).query.teamsHistories.findMany({
    columns: { personId: true, what: true },
    where: { aboutId: trainingId, by: { ne: "zoonk" } },
  });

  if (done.every((one) => one.personId === personId && ONLY_ASKED.has(one.what))) {
    await putAway(tx, { now, organizationId, trainingId, userId });
  }
}
