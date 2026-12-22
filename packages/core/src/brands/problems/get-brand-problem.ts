import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { toListPage } from "../_utils/list-page";
import { type AskedProblem, type ProblemSummary, askedProblems } from "./_utils/asked-problems";
import { type ProblemWords, listWords } from "./_utils/problem-words";

export type { ProblemWords } from "./_utils/problem-words";

export type BrandProblemDetail = ProblemSummary & {
  /** The course that answers it. `isReady` once it has its lessons; null until someone asks for one. */
  course: { id: string; isReady: boolean; title: string } | null;
};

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

  const own = { id: problemId, organizationId: reader.organizationId };

  const [[asked], row] = await Promise.all([
    prisma.$queryRaw<AskedProblem[]>`
      SELECT * FROM (${askedProblems(reader.organizationId)}) asked WHERE id = ${problemId}::uuid
    `,
    prisma.brandProblem.findFirst({
      include: {
        course: { select: { archivedAt: true, id: true, outlineStatus: true, title: true } },
      },
      where: own,
    }),
  ]);

  if (!row) {
    return { status: "notFound" };
  }

  const page = toListPage(askedPage);
  const course = row.course?.archivedAt ? null : row.course;

  const { pages, words } = reader.subscribed
    ? await listWords({ organizationId: reader.organizationId, page, problemId })
    : { pages: 1, words: [] };

  return {
    page,
    pages,
    problem: {
      course:
        course && course.outlineStatus !== "failed"
          ? { id: course.id, isReady: course.outlineStatus === "completed", title: course.title }
          : null,
      id: row.id,
      language: row.language,
      people: asked?.people ?? 0,
      tickets: row.ticketCount,
      title: row.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
    words,
  };
}
