import "server-only";
import { db, sql } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type AskedProblem, type ProblemSummary, askedProblems } from "./_utils/asked-problems";

export type { ProblemSummary } from "./_utils/asked-problems";

export type ProblemList = { page: number; pages: number; problems: ProblemSummary[] };

type ListedRow = AskedProblem & { total: number };

async function listGroup({
  hasLesson,
  organizationId,
  page,
}: {
  hasLesson: boolean;
  organizationId: string;
  page: number;
}): Promise<ProblemList> {
  const rows = (
    await db.execute<ListedRow>(sql`
    SELECT *, (count(*) OVER ())::int AS total FROM (${askedProblems(organizationId)}) asked
    WHERE "hasLesson" = ${hasLesson}
    ORDER BY people + tickets DESC, id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `)
  ).rows;

  return {
    page,
    pages: countPages(rows[0]?.total ?? 0),
    problems: rows.map(({ id, language, people, tickets, title }) => ({
      id,
      language,
      people,
      tickets,
      title,
    })),
  };
}

/**
 * What people bring to the company, the most asked first: the problems no lesson answers, then the
 * ones one does. Counts only, so a company that doesn't subscribe reads them too.
 */
export async function listBrandProblems({
  answeredPage,
  organizationId,
  waitingPage,
}: { answeredPage?: number; organizationId?: string; waitingPage?: number } = {}): Promise<
  BrandRefusal | { answered: ProblemList; status: "ready"; waiting: ProblemList }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const [waiting, answered] = await Promise.all([
    listGroup({
      hasLesson: false,
      organizationId: reader.organizationId,
      page: toListPage(waitingPage),
    }),
    listGroup({
      hasLesson: true,
      organizationId: reader.organizationId,
      page: toListPage(answeredPage),
    }),
  ]);

  return { answered, status: "ready", waiting };
}
