import "server-only";
import { type TransactionClient, db, jsonAt, matching, sql, tables } from "@zoonk/db";
import { type z } from "zod";
import { findProduct } from "../../companies/get-company-editor";
import { type ProposedFix, prepareBatch, storeBatch } from "../../content-fixes/_utils/fix-batch";
import { type FixScope } from "../../content-fixes/_utils/fix-scope";
import { resolveReleaseMove } from "../../content-fixes/handlers/course-release";
import {
  resolveLessonRewrite,
  type rewriteSourceSchema,
} from "../../content-fixes/handlers/lesson-rewrite";
import {
  type ReleaseComparisonResult,
  releaseComparisonSchema,
} from "../../library/products/release-comparison";
import { findBrandSubscription } from "../sites/subscription";
import { REWRITE_CLIENT } from "./_utils/rewrite-client";

type Source = z.infer<typeof rewriteSourceSchema>;
type Lesson = { id: string; /** What changes in this one, in a line. */ why?: string };

type Proposed = { batchId: string; status: "proposed" } | { status: "nothing" };

async function findScope(organizationId: string): Promise<FixScope> {
  const product = await findProduct(organizationId);
  return { kind: "company", organizationId, product, seesTeam: true };
}

/** One source is asked about once for each thing it changes to, for each course a release moves. */
function toRequestKey({ courseId, source }: { courseId?: string; source: Source }): string {
  return ["rewrite", source.kind, source.id, source.version, courseId].filter(Boolean).join(":");
}

/**
 * A newer change to the same document takes the place of what an older one asked for these lessons.
 * The older proposal's other lessons still wait: another of its pages changed those.
 */
function closeOlder(
  tx: TransactionClient,
  {
    lessonIds,
    organizationId,
    source,
  }: { lessonIds: readonly string[]; organizationId: string; source: Source },
) {
  return tx
    .update(tables.contentFixes)
    .set({ decidedAt: new Date(), status: "withdrawn" })
    .where(
      matching.contentFixes({
        RAW: (row) =>
          jsonAt(row.changes).contains([
            { op: "rewrite", source: { id: source.id, kind: source.kind } },
          ]),
        organizationId,
        proposerClientId: REWRITE_CLIENT,
        status: "proposed",
        unit: "lesson",
        unitId: { in: [...lessonIds] },
      }),
    );
}

/** Leaves out what can't be written again, so one archived lesson doesn't stop the others. */
async function listRewritable({
  lessons,
  organizationId,
  source,
}: {
  lessons: readonly Lesson[];
  organizationId: string;
  source: Source;
}): Promise<ProposedFix["changes"][]> {
  const scope = await findScope(organizationId);

  const checked = await Promise.all(
    lessons.map(async ({ id, why }) => {
      const rewrite = { id, source, why: why ?? null };
      const found = await resolveLessonRewrite(db, rewrite, scope);
      return found.ok ? [rewrite] : [];
    }),
  );

  return checked
    .flat()
    .map((rewrite) => [
      (client: TransactionClient) => resolveLessonRewrite(client, rewrite, scope),
    ]);
}

async function propose({
  courseId,
  organizationId,
  proposals,
  source,
}: {
  courseId?: string;
  organizationId: string;
  proposals: ProposedFix[];
  source: Source;
}): Promise<Proposed> {
  const scope = await findScope(organizationId);

  if (proposals.length === 0 || !(await findBrandSubscription({ organizationId }))) {
    return { status: "nothing" };
  }

  const batch = await prepareBatch(proposals, scope);

  if ("problems" in batch) {
    throw new Error(`Lessons to write again couldn't be proposed: ${batch.problems.join(" ")}`);
  }

  const requestKey = toRequestKey({ courseId, source });

  const stored = await storeBatch<{ batchId: string }>({
    admit: async (tx) => {
      await tx.execute(
        sql`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE`,
      );

      const earlier = await tx.query.contentFixes.findFirst({
        columns: { batchId: true },
        where: { organizationId, requestKey },
      });

      if (!earlier && source.kind !== "release") {
        await closeOlder(tx, {
          lessonIds: batch.prepared.map(({ fix }) => fix.unit.id),
          organizationId,
          source,
        });
      }

      return earlier ?? null;
    },
    batch: batch.prepared,
    proposer: { clientId: REWRITE_CLIENT, userId: null },
    requestKey,
    scope,
  });

  return { batchId: stored.batchId, status: "proposed" };
}

/**
 * Internal workflow bridge: asks a subscribed company whether lessons of its own courses are
 * written again, because something they teach changed. Nobody is behind the proposal, and nothing
 * is written until an admin approves it, which starts the rewrites on the company's bill. Calling
 * it again for the same source and version finds the same batch. Everyone on the team reads
 * `reason` and each lesson's `why`.
 */
export async function proposeLessonRewrites({
  lessons,
  organizationId,
  reason,
  source,
}: {
  lessons: readonly Lesson[];
  organizationId: string;
  reason: string;
  source: Source;
}): Promise<Proposed> {
  const rewrites = await listRewritable({ lessons, organizationId, source });

  return propose({
    organizationId,
    proposals: rewrites.map((changes) => ({ changes, reason })),
    source,
  });
}

/** The same for a course that would teach a new release: the move itself and the lessons it changes. */
export async function proposeCourseRelease({
  comparison,
  courseId,
  fromReleaseId,
  organizationId,
  toReleaseId,
}: {
  comparison: ReleaseComparisonResult;
  courseId: string;
  fromReleaseId: string | null;
  organizationId: string;
  toReleaseId: string;
}): Promise<Proposed> {
  const source = { id: toReleaseId, kind: "release" as const, version: toReleaseId };
  const reason = comparison.whatsNew?.offer ?? comparison.release;

  const move = {
    comparison: releaseComparisonSchema.parse(comparison),
    fromReleaseId,
    id: courseId,
    toReleaseId,
  };

  const rewrites = await listRewritable({
    lessons: comparison.changes.map(({ lessonId, what }) => ({ id: lessonId, why: what })),
    organizationId,
    source,
  });

  const scope = await findScope(organizationId);

  return propose({
    courseId,
    organizationId,
    proposals: [
      { changes: [(client) => resolveReleaseMove(client, move, scope)], reason },
      ...rewrites.map((changes) => ({ changes, reason })),
    ],
    source,
  });
}
