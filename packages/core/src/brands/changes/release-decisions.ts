import "server-only";
import { db, jsonAt } from "@zoonk/db";
import { z } from "zod";
import { releaseMoveSchema } from "../../content-fixes/handlers/course-release";
import { findBrandSubscription } from "../sites/subscription";

type ReleaseDecisions = {
  /** Its run, which the approval owes, hasn't moved the course yet. */
  approved: ReadonlySet<string>;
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

  const fixes = await db.query.contentFixes.findMany({
    columns: { changes: true, status: true },
    where: {
      RAW: (row) => jsonAt(row.changes).contains([{ op: "moveToRelease" }]),
      organizationId,
      unit: "course",
      unitId: courseId,
    },
  });

  const moves = fixes.flatMap(({ changes, status }) =>
    z
      .array(releaseMoveSchema)
      .parse(changes)
      .map(({ toReleaseId }) => ({ status, toReleaseId })),
  );

  const idsOf = (statuses: readonly string[]) =>
    new Set(moves.filter((move) => statuses.includes(move.status)).map((move) => move.toReleaseId));

  return {
    approved: idsOf(["applied"]),
    declined: idsOf(["rejected"]),
    waiting: idsOf(["approved", "proposed"]),
  };
}
