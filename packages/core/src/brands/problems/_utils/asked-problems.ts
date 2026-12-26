import { type SQL, db, sql } from "@zoonk/db";
import { isCustomerSql } from "../../_utils/team-only";
import { problemRoots } from "./merged-problems";

export type AskedProblem = {
  /** A course on the page has its lessons listed, written or not. */
  hasLesson: boolean;
  id: string;
  /** Its lessons are being named now. */
  isWriting: boolean;
  language: string;
  /** People who brought it, guests included and the team left out. */
  people: number;
  tickets: number;
  title: string;
};

/** A problem as the dashboard's lists show it: what it is and how often it came up. */
export type ProblemSummary = Omit<AskedProblem, "hasLesson" | "isWriting">;

/**
 * Every problem of a company's, asked or not, with how often it was. Problems merged into another
 * count under it, each person once. `since` counts only the people who asked from then on.
 */
export function countedProblems(organizationId: string, since?: Date): SQL {
  const asked = sql`organization_id = ${organizationId}::uuid ${since ? sql`AND created_at >= ${since}` : sql``}`;

  return sql`
    SELECT
      problem.id,
      problem.language,
      problem.title,
      sum(part.ticket_count)::int AS tickets,
      COALESCE(asking.people, 0) AS people,
      bool_or(EXISTS (
        SELECT 1 FROM course_chapters placed
        JOIN chapter_lessons taught ON taught.chapter_id = placed.chapter_id
        WHERE placed.course_id = part.course_id
      ) OR listed.course_id IS NOT NULL) AS "hasLesson",
      COALESCE(bool_or(
        answer.outline_status IN ('pending', 'running') AND listed.course_id IS NULL
      ), false) AS "isWriting"
    FROM (${problemRoots(organizationId)}) root
    JOIN brand_problems problem ON problem.id = root.root_id
    JOIN brand_problems part ON part.id = root.id
    LEFT JOIN courses answer ON answer.id = part.course_id
    LEFT JOIN academy_courses listed ON listed.course_id = part.course_id
    LEFT JOIN (
      SELECT root.root_id, count(DISTINCT asked.user_id)::int AS people
      FROM (
        SELECT brand_problem_id, user_id FROM goals WHERE ${asked}
        UNION
        SELECT brand_problem_id, user_id FROM onboarding_drafts WHERE ${asked}
      ) asked
      JOIN (${problemRoots(organizationId)}) root ON root.id = asked.brand_problem_id
      WHERE ${isCustomerSql({ organizationId, userId: sql`asked.user_id` })}
      GROUP BY root.root_id
    ) asking ON asking.root_id = problem.id
    GROUP BY problem.id, asking.people
  `;
}

/** The ones someone asked, so a suggestion nobody picked isn't there. */
export function askedProblems(organizationId: string, since?: Date): SQL {
  return sql`
    SELECT * FROM (${countedProblems(organizationId, since)}) counted
    WHERE tickets > 0 OR people > 0
  `;
}

/** The one most people have that no lesson answers, now or soon. */
export async function findTopProblem(organizationId: string): Promise<AskedProblem | null> {
  const [top] = (
    await db.execute<AskedProblem>(sql`
    SELECT * FROM (${askedProblems(organizationId)}) asked
    WHERE NOT "hasLesson" AND NOT "isWriting"
    ORDER BY people + tickets DESC, id
    LIMIT 1
  `)
  ).rows;

  return top ?? null;
}
