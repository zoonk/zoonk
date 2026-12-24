import "server-only";
import { prisma, queryRows, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { toListPage } from "../_utils/list-page";
import { ASKED_COLUMNS, type ProblemSummary, askedProblems } from "./_utils/asked-problems";
import { type ProblemWords, listWords } from "./_utils/problem-words";

export type { ProblemWords } from "./_utils/problem-words";

export type BrandProblemDetail = ProblemSummary & {
  /** The course that answers it. `isReady` once it has its lessons; null until someone asks for one. */
  course: { id: string; isReady: boolean; title: string } | null;
  /** The problems merged into this one, each of which can be taken out again. */
  merged: { id: string; title: string }[];
  /** The problem this one was merged into, which it counts under. */
  mergedInto: { id: string; title: string } | null;
  /** Whether everyone sees it: `written` with the page for good, `added` by the team, or neither. */
  onPage: "added" | "no" | "written";
  /** What it says beside its title, which anyone who picks it on the page gets. */
  summary: string | null;
};

const ANSWER_COLUMNS = ["archivedAt", "id", "outlineStatus", "title"] as const;

function toOnPage({
  publishedAt,
  starterPosition,
}: {
  publishedAt: Date | null;
  starterPosition: number | null;
}): BrandProblemDetail["onPage"] {
  if (starterPosition !== null) {
    return "written";
  }

  return publishedAt ? "added" : "no";
}

/**
 * One problem people brought. Whose words they are shows only to a subscribed company, and only for
 * people who accepted what it sees.
 */
export async function getBrandProblem({
  organizationId,
  page: askedPage,
  problemId,
}: {
  organizationId?: string;
  page?: number;
  problemId: string;
}): Promise<
  | BrandRefusal
  | {
      page: number;
      pages: number;
      problem: BrandProblemDetail;
      status: "ready";
      subscribed: boolean;
      words: ProblemWords[];
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  if (!isUuid(problemId)) {
    return { status: "notFound" };
  }

  const [[asked], row] = await Promise.all([
    queryRows(
      sql`
      SELECT * FROM (${askedProblems(reader.organizationId)}) asked WHERE id = ${problemId}::uuid
    `,
      ASKED_COLUMNS,
    ),
    prisma.orm.public.BrandProblem.where({ id: problemId, organizationId: reader.organizationId })
      .include("course", (course) => course.select(...ANSWER_COLUMNS))
      .include("merged", (merged) =>
        merged
          .orderBy((problem) => problem.title.asc())
          .select("id", "title")
          .include("course", (course) => course.select(...ANSWER_COLUMNS)),
      )
      .include("mergedInto", (problem) => problem.select("id", "title"))
      .first(),
  ]);

  if (!row) {
    return { status: "notFound" };
  }

  const page = toListPage(askedPage);

  const course = [row, ...row.merged]
    .map((part) => part.course)
    .find((answer) => answer && !answer.archivedAt && answer.outlineStatus !== "failed");

  const { pages, words } = reader.subscribed
    ? await listWords({ organizationId: reader.organizationId, page, problemId })
    : { pages: 1, words: [] };

  return {
    page,
    pages,
    problem: {
      course: course
        ? { id: course.id, isReady: course.outlineStatus === "completed", title: course.title }
        : null,
      id: row.id,
      language: row.language,
      merged: row.merged.map(({ id, title }) => ({ id, title })),
      mergedInto: row.mergedInto,
      onPage: toOnPage(row),
      people: asked?.people ?? 0,
      summary: row.summary === row.title ? null : row.summary,
      tickets: asked?.tickets ?? 0,
      title: row.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
    words,
  };
}
