import { type SQL, db, sql } from "@zoonk/db";
import { problemRoots } from "./merged-problems";

/** What people ask a company, by how often: the most asked first. */
export type AskedProblem = {
  /** Times visitors sent it from the company's page. */
  asks: number;
  /** Its title is a visitor's own words. */
  fromVisitor: boolean;
  id: string;
  language: string;
  /** The course that answers it, on the page or not. */
  lesson: { courseId: string; isOnPage: boolean; title: string } | null;
  /** Support tickets the company sent about it, and questions it typed. */
  tickets: number;
  title: string;
};

/**
 * Every problem of a company's with how often it was asked, which is never for the ones it only
 * teaches. Those merged into another count under it, and one's answer is the other's too.
 */
export function countedProblems(organizationId: string): SQL {
  return sql`
    SELECT
      problem.id,
      problem.language,
      problem.title,
      problem.from_visitor AS "fromVisitor",
      sum(part.ask_count)::int AS asks,
      sum(part.ticket_count)::int AS tickets,
      (
        array_agg(
          jsonb_build_object(
            'courseId', answer.id,
            'isOnPage', placed.course_id IS NOT NULL AND COALESCE(original.hidden_at, placed.hidden_at) IS NULL,
            'title', answer.title
          )
          ORDER BY part.id = problem.id DESC, part.id
        ) FILTER (WHERE answer.id IS NOT NULL)
      )[1] AS lesson
    FROM (${problemRoots(organizationId)}) root
    JOIN brand_problems problem ON problem.id = root.root_id
    JOIN brand_problems part ON part.id = root.id
    LEFT JOIN courses answer
      ON answer.id = part.course_id
      AND answer.archived_at IS NULL
      AND EXISTS (
        SELECT 1 FROM course_chapters chapter
        JOIN chapter_lessons taught ON taught.chapter_id = chapter.chapter_id
        WHERE chapter.course_id = answer.id
      )
    LEFT JOIN academy_courses placed ON placed.course_id = answer.id
    LEFT JOIN academy_courses original ON original.course_id = placed.original_id
    GROUP BY problem.id
  `;
}

/** The ones somebody asked. */
export function askedProblems(organizationId: string): SQL {
  return sql`
    SELECT * FROM (${countedProblems(organizationId)}) counted WHERE asks > 0 OR tickets > 0
  `;
}

/** A sort of `askedProblems`, the same wherever they're listed. */
export const MOST_ASKED: SQL = sql`asks + tickets DESC, id`;

/** The one asked most that no lesson answers. */
export async function findTopProblem(organizationId: string): Promise<AskedProblem | null> {
  const [top] = (
    await db.execute<AskedProblem>(sql`
    SELECT * FROM (${askedProblems(organizationId)}) asked
    WHERE lesson IS NULL
    ORDER BY ${MOST_ASKED}
    LIMIT 1
  `)
  ).rows;

  return top ?? null;
}
