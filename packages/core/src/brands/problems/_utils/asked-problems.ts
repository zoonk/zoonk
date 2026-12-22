import { type Sql, prisma, sql } from "@zoonk/db";

export type AskedProblem = {
  hasLesson: boolean;
  id: string;
  /** Its lessons are being named now. */
  isWriting: boolean;
  language: string;
  /** People who brought it, guests included. */
  people: number;
  tickets: number;
  title: string;
};

/** A problem as the dashboard's lists show it: what it is and how often it came up. */
export type ProblemSummary = Omit<AskedProblem, "hasLesson" | "isWriting">;

/**
 * A company's problems with how often each was asked, the most asked first. One nobody asked yet,
 * such as a suggestion nobody picked, isn't there. `since` counts only the people who asked from then on.
 */
export function askedProblems(organizationId: string, since?: Date): Sql {
  const asked = sql`organization_id = ${organizationId}::uuid ${since ? sql`AND created_at >= ${since}` : sql``}`;

  return sql`
    SELECT
      problem.id,
      problem.language,
      problem.title,
      problem.ticket_count AS tickets,
      count(DISTINCT asking.user_id)::int AS people,
      EXISTS (
        SELECT 1 FROM course_chapters placed
        JOIN chapter_lessons taught ON taught.chapter_id = placed.chapter_id
        WHERE placed.course_id = problem.course_id
      ) AS "hasLesson",
      COALESCE(answer.outline_status IN ('pending', 'running'), false) AS "isWriting"
    FROM brand_problems problem
    LEFT JOIN courses answer ON answer.id = problem.course_id
    LEFT JOIN (
      SELECT brand_problem_id, user_id FROM goals WHERE ${asked}
      UNION
      SELECT brand_problem_id, user_id FROM onboarding_drafts WHERE ${asked}
    ) asking ON asking.brand_problem_id = problem.id
    WHERE problem.organization_id = ${organizationId}::uuid
    GROUP BY problem.id, answer.id
    HAVING problem.ticket_count > 0 OR count(asking.user_id) > 0
  `;
}

/** The one most people have that no lesson answers, now or soon. */
export async function findTopProblem(organizationId: string): Promise<AskedProblem | null> {
  const [top] = await prisma.$queryRaw<AskedProblem[]>`
    SELECT * FROM (${askedProblems(organizationId)}) asked
    WHERE NOT "hasLesson" AND NOT "isWriting"
    ORDER BY people + tickets DESC, id
    LIMIT 1
  `;

  return top ?? null;
}
