import { type SQL, type TransactionClient, db, sql } from "@zoonk/db";
import { ANSWERED_PROBLEM } from "./answered-problem";

/** Each of a company's problems with the one it counts under: itself, or the end of its merges. */
export function problemRoots(organizationId: string): SQL {
  return sql`
    WITH RECURSIVE rooted AS (
      SELECT id, id AS root_id FROM brand_problems
      WHERE organization_id = ${organizationId}::uuid AND merged_into_id IS NULL
      UNION ALL
      SELECT problem.id, rooted.root_id FROM brand_problems problem
      JOIN rooted ON problem.merged_into_id = rooted.id
    )
    SELECT id, root_id FROM rooted
  `;
}

/** The problem this one is part of now, and every step on the way there, itself first. */
export async function listMergeSteps(
  problemId: string,
  client: TransactionClient = db,
): Promise<string[]> {
  const steps = (
    await client.execute<{ id: string }>(sql`
    WITH RECURSIVE step AS (
      SELECT id, merged_into_id, 0 AS depth FROM brand_problems WHERE id = ${problemId}::uuid
      UNION
      SELECT problem.id, problem.merged_into_id, step.depth + 1 FROM brand_problems problem
      JOIN step ON problem.id = step.merged_into_id
    )
    SELECT id::text AS id FROM step ORDER BY depth
  `)
  ).rows;

  return steps.map((step) => step.id);
}

/**
 * Where what someone new brings goes: the problem everyone's counts under, or, while that one has no
 * answer, the nearest that has. A merge never takes an answer away from a customer.
 */
export async function findAnsweringProblemId(problemId: string): Promise<string> {
  const steps = await listMergeSteps(problemId);

  if (steps.length < 2) {
    return problemId;
  }

  const answered = await db.query.brandProblems.findMany({
    columns: { id: true },
    where: { ...ANSWERED_PROBLEM, id: { in: [...steps] } },
  });

  const ids = new Set(answered.map((problem) => problem.id));
  return steps.findLast((id) => ids.has(id)) ?? problemId;
}
