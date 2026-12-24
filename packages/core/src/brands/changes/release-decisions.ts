import "server-only";
import { and, jsonAt, prisma } from "@zoonk/db";
import { z } from "zod";
import { releaseMoveSchema } from "../../content-fixes/handlers/course-release";
import { findBrandSubscription } from "../sites/subscription";

type ReleaseDecisions = {
  /** The approved batch by its release, for a course its run hasn't moved yet. */
  approved: ReadonlyMap<string, string>;
  declined: ReadonlySet<string>;
  waiting: ReadonlySet<string>;
};

/**
 * What a subscribed company decided about each release its course could move to. Null for a course
 * whose releases need no one's approval.
 */
export async function findReleaseDecisions({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId: string | null;
}): Promise<ReleaseDecisions | null> {
  if (!organizationId || !(await findBrandSubscription({ organizationId }))) {
    return null;
  }

  const fixes = await prisma.orm.public.ContentFix.where((row, tools) =>
    and(
      jsonAt(tools, row.changes).contains([{ op: "moveToRelease" }]),
      row.organizationId.eq(organizationId),
      row.unit.eq("course"),
      row.unitId.eq(courseId),
    ),
  )
    .select("batchId", "changes", "status")
    .all();

  const moves = fixes.flatMap(({ batchId, changes, status }) =>
    z
      .array(releaseMoveSchema)
      .parse(changes)
      .map(({ toReleaseId }) => ({ batchId, status, toReleaseId })),
  );

  const idsOf = (statuses: readonly string[]) =>
    new Set(moves.filter((move) => statuses.includes(move.status)).map((move) => move.toReleaseId));

  return {
    approved: new Map(
      moves
        .filter((move) => move.status === "applied")
        .map((move) => [move.toReleaseId, move.batchId]),
    ),
    declined: idsOf(["rejected"]),
    waiting: idsOf(["approved", "proposed"]),
  };
}
