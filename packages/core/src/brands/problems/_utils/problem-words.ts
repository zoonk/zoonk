import { db, sql } from "@zoonk/db";
import { LIST_PAGE_SIZE, countPages, getPageOffset } from "../../_utils/list-page";
import { problemRoots } from "./merged-problems";

export type ProblemWords = {
  askedAt: string;
  id: string;
  person: { id: string; image: string | null; name: string };
  words: string;
};

type WordsRow = {
  askedAt: Date;
  id: string;
  image: string | null;
  name: string;
  total: number;
  userId: string;
  words: string;
};

/**
 * The latest words of each person who agreed that the company reads them, those who brought a
 * problem merged into this one included. Someone who picked the
 * problem from the page's suggestions wrote nothing.
 */
export async function listWords({
  organizationId,
  page,
  problemId,
}: {
  organizationId: string;
  page: number;
  problemId: string;
}): Promise<{ pages: number; words: ProblemWords[] }> {
  const rows = (
    await db.execute<WordsRow>(sql`
    SELECT *, (count(*) OVER ())::int AS total FROM (
      SELECT DISTINCT ON (draft.user_id)
        draft.id,
        draft.prompt AS words,
        draft.created_at AS "askedAt",
        person.user_id AS "userId",
        COALESCE(NULLIF(btrim(account.name), ''), account.email) AS name,
        account.image
      FROM onboarding_drafts draft
      JOIN brand_problems problem ON problem.id = draft.brand_problem_id
      JOIN brand_people person
        ON person.user_id = draft.user_id AND person.organization_id = draft.organization_id
      JOIN users account ON account.id = draft.user_id
      WHERE draft.brand_problem_id IN (
          SELECT id FROM (${problemRoots(organizationId)}) root WHERE root_id = ${problemId}::uuid
        )
        AND draft.organization_id = ${organizationId}::uuid
        AND person.consented_at IS NOT NULL
        AND draft.prompt NOT IN ('', problem.title)
      ORDER BY draft.user_id, draft.created_at DESC
    ) latest
    ORDER BY "askedAt" DESC, id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `)
  ).rows;

  return {
    pages: countPages(rows[0]?.total ?? 0),
    words: rows.map(({ askedAt, id, image, name, userId, words }) => ({
      askedAt: askedAt.toISOString(),
      id,
      person: { id: userId, image, name },
      words,
    })),
  };
}
