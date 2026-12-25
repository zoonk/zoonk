import "server-only";
import { type Filter, db, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { toListPage } from "../_utils/list-page";
import { type AskedProblem, type ProblemSummary, askedProblems } from "./_utils/asked-problems";
import { type ProblemWords, listWords } from "./_utils/problem-words";

export type { ProblemWords } from "./_utils/problem-words";

export type BrandProblemDetail = ProblemSummary & {
  /**
   * The course that answers it. `isReady` once its lessons are named; null until someone asks for
   * one. `isOnPage` while everyone finds it on the company's page.
   */
  course: { id: string; isOnPage: boolean; isReady: boolean; title: string } | null;
  /** The problems merged into this one, each of which can be taken out again. */
  merged: { id: string; title: string }[];
  /** The problem this one was merged into, which it counts under. */
  mergedInto: { id: string; title: string } | null;
  /** What it says beside its title, which anyone who picks it on the page gets. */
  summary: string | null;
};

const COURSE_SELECT = {
  columns: { archivedAt: true, id: true, outlineStatus: true, title: true },
  with: {
    academyCourse: {
      columns: { hiddenAt: true },
      with: { original: { columns: { hiddenAt: true } } },
    },
  },
} as const;

function isOnPage(
  place: { hiddenAt: Date | null; original: { hiddenAt: Date | null } | null } | null,
): boolean {
  return place !== null && (place.original ?? place).hiddenAt === null;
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

  const own = {
    id: problemId,
    organizationId: reader.organizationId,
  } satisfies Filter<"brandProblems">;

  const [[asked], row] = await Promise.all([
    db
      .execute<AskedProblem>(sql`
      SELECT * FROM (${askedProblems(reader.organizationId)}) asked WHERE id = ${problemId}::uuid
    `)
      .then(({ rows }) => rows),
    db.query.brandProblems.findFirst({
      where: own,
      with: {
        course: { ...COURSE_SELECT },
        merged: {
          columns: { id: true, title: true },
          orderBy: { title: "asc" },
          with: { course: { ...COURSE_SELECT } },
        },
        mergedInto: { columns: { id: true, title: true } },
      },
    }),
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
        ? {
            id: course.id,
            isOnPage: isOnPage(course.academyCourse),
            isReady: course.outlineStatus === "completed" || course.academyCourse !== null,
            title: course.title,
          }
        : null,
      id: row.id,
      language: row.language,
      merged: row.merged.map(({ id, title }) => ({ id, title })),
      mergedInto: row.mergedInto,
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
