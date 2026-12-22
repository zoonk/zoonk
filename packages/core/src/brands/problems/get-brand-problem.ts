import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type AskedProblem, type ProblemSummary, askedProblems } from "./_utils/asked-problems";

export type ProblemWords = {
  id: string;
  person: { id: string; image: string | null; name: string };
  words: string;
};

export type BrandProblemDetail = ProblemSummary & {
  /** The course that answers it, once it has a lesson. */
  course: { id: string; title: string } | null;
};

type WordsRow = {
  id: string;
  image: string | null;
  name: string;
  total: number;
  userId: string;
  words: string;
};

/**
 * The latest words of each person who agreed that the company reads them. Someone who picked the
 * problem from the page's suggestions wrote nothing.
 */
async function listWords({
  organizationId,
  page,
  problemId,
}: {
  organizationId: string;
  page: number;
  problemId: string;
}): Promise<{ pages: number; words: ProblemWords[] }> {
  const rows = await prisma.$queryRaw<WordsRow[]>`
    SELECT *, (count(*) OVER ())::int AS total FROM (
      SELECT DISTINCT ON (draft.user_id)
        draft.id,
        draft.prompt AS words,
        draft.created_at AS "askedAt",
        person.user_id AS "userId",
        account.name,
        account.image
      FROM onboarding_drafts draft
      JOIN brand_problems problem ON problem.id = draft.brand_problem_id
      JOIN brand_people person
        ON person.user_id = draft.user_id AND person.organization_id = draft.organization_id
      JOIN users account ON account.id = draft.user_id
      WHERE draft.brand_problem_id = ${problemId}::uuid
        AND draft.organization_id = ${organizationId}::uuid
        AND person.consented_at IS NOT NULL
        AND draft.prompt NOT IN ('', problem.title)
      ORDER BY draft.user_id, draft.created_at DESC
    ) latest
    ORDER BY "askedAt" DESC, id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `;

  return {
    pages: countPages(rows[0]?.total ?? 0),
    words: rows.map(({ id, image, name, userId, words }) => ({
      id,
      person: { id: userId, image, name },
      words,
    })),
  };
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

  const own = { id: problemId, organizationId: reader.organizationId };

  const [[asked], row] = await Promise.all([
    prisma.$queryRaw<AskedProblem[]>`
      SELECT * FROM (${askedProblems(reader.organizationId)}) asked WHERE id = ${problemId}::uuid
    `,
    prisma.brandProblem.findFirst({
      include: { course: { select: { id: true, title: true } } },
      where: own,
    }),
  ]);

  if (!row) {
    return { status: "notFound" };
  }

  const page = toListPage(askedPage);

  const { pages, words } = reader.subscribed
    ? await listWords({ organizationId: reader.organizationId, page, problemId })
    : { pages: 1, words: [] };

  return {
    page,
    pages,
    problem: {
      course: asked?.hasLesson ? row.course : null,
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
