import "server-only";
import { db, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type AskedProblem, askedProblems } from "./_utils/asked-problems";

const TARGETS = 100;

export type MergeTarget = Pick<AskedProblem, "id" | "people" | "tickets" | "title">;

/** The problems this one could be the same as: the others people have, in its language. */
export async function listMergeTargets({
  organizationId,
  problemId,
}: {
  organizationId?: string;
  problemId: string;
}): Promise<BrandRefusal | { status: "ready"; targets: MergeTarget[] }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const problem = isUuid(problemId)
    ? await db.query.brandProblems.findFirst({
        columns: { language: true },
        where: { id: problemId, organizationId: reader.organizationId },
      })
    : null;

  if (!problem) {
    return { status: "notFound" };
  }

  const targets = (
    await db.execute<MergeTarget>(sql`
    SELECT id, people, tickets, title FROM (${askedProblems(reader.organizationId)}) asked
    WHERE language = ${problem.language} AND id <> ${problemId}::uuid
    ORDER BY people + tickets DESC, id
    LIMIT ${TARGETS}
  `)
  ).rows;

  return { status: "ready", targets };
}
