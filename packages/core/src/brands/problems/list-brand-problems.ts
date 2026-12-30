import "server-only";
import { db, sql } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type AskedProblem, MOST_ASKED, askedProblems } from "./_utils/asked-problems";

export type { AskedProblem } from "./_utils/asked-problems";

type ListedRow = AskedProblem & { total: number };

/**
 * What people ask the company, the most asked first: what visitors sent from its page, its support
 * tickets and the questions it typed. It names nobody, so a company that doesn't subscribe reads it
 * too.
 */
export async function listBrandProblems({
  organizationId,
  page: askedPage,
  waiting = false,
}: {
  organizationId?: string;
  page?: number;
  /** Only what no lesson answers. */
  waiting?: boolean;
} = {}): Promise<
  | BrandRefusal
  | {
      /** How often the most asked one was, on whatever page it is. */
      most: number;
      page: number;
      pages: number;
      problems: AskedProblem[];
      status: "ready";
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const page = toListPage(askedPage);

  const rows = (
    await db.execute<ListedRow & { most: number }>(sql`
    SELECT *, (count(*) OVER ())::int AS total, (max(asks + tickets) OVER ())::int AS most
    FROM (${askedProblems(reader.organizationId)}) asked
    ${waiting ? sql`WHERE lesson IS NULL` : sql``}
    ORDER BY ${MOST_ASKED}
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `)
  ).rows;

  return {
    most: rows[0]?.most ?? 0,
    page,
    pages: countPages(rows[0]?.total ?? 0),
    problems: rows.map(({ most: _most, total: _total, ...problem }) => problem),
    status: "ready",
  };
}
