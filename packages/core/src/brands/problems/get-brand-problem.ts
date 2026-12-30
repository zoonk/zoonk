import "server-only";
import { db, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type AskedProblem, countedProblems } from "./_utils/asked-problems";
import { problemRoots } from "./_utils/merged-problems";

export type BrandProblemDetail = AskedProblem & {
  /** The problems merged into this one, each of which can be taken out again. */
  merged: { id: string; title: string }[];
  /** The problem this one was merged into, whose counts and lesson it shows. */
  mergedInto: { id: string; title: string } | null;
  /** What it says beside its title. */
  summary: string | null;
};

/** One thing people ask the company. */
export async function getBrandProblem({
  organizationId,
  problemId,
}: {
  organizationId?: string;
  problemId: string;
}): Promise<BrandRefusal | { problem: BrandProblemDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  if (!isUuid(problemId)) {
    return { status: "notFound" };
  }

  const own = { id: problemId, organizationId: reader.organizationId };

  const [[counted], row] = await Promise.all([
    db
      .execute<AskedProblem>(sql`
      SELECT counted.* FROM (${countedProblems(reader.organizationId)}) counted
      JOIN (${problemRoots(reader.organizationId)}) root ON root.root_id = counted.id
      WHERE root.id = ${problemId}::uuid
    `)
      .then(({ rows }) => rows),
    db.query.brandProblems.findFirst({
      where: own,
      with: {
        merged: { columns: { id: true, title: true }, orderBy: { title: "asc" } },
        mergedInto: { columns: { id: true, title: true } },
      },
    }),
  ]);

  if (!row || !counted) {
    return { status: "notFound" };
  }

  const { fromVisitor, id, language, merged, mergedInto, summary, title } = row;

  return {
    problem: {
      ...counted,
      fromVisitor,
      id,
      language,
      merged,
      mergedInto,
      summary: summary === title ? null : summary,
      title,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
