import "server-only";
import { type TransactionClient, prisma, sql } from "@zoonk/db";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { type ProblemIdentityRequest } from "../../library/identity/_utils/identity-requests";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { type RequestReading } from "./problem-request";

const PROBLEM_LOCK_NAMESPACE = 51_886;

export type ProblemScope = { language: string; organizationId: string };

async function findLatestProblemId(
  { language, organizationId }: ProblemScope,
  db: TransactionClient = prisma,
): Promise<string | null> {
  const latest = await db.brandProblem.findFirst({
    orderBy: { id: "desc" },
    select: { id: true },
    where: { language, organizationId },
  });

  return latest?.id ?? null;
}

/** Read before searching, so the save knows whether a problem landed since. */
export function readLatestProblem(scope: ProblemScope): Promise<string | null> {
  return findLatestProblemId(scope);
}

export type SavedProblem = { problemId: string; status: "saved" } | { status: "searchAgain" };

/**
 * Two people can bring one new problem at once in different words, which no unique key catches. So
 * a company's new problems are saved one at a time, and one that landed since this search sends it
 * back to look again instead of making a second.
 */
export async function saveProblem({
  courseId = null,
  latestId,
  reading,
  request,
}: {
  /** The course on the company's page that solves it. */
  courseId?: string | null;
  latestId: string | null;
  reading: RequestReading;
  request: ProblemIdentityRequest;
}): Promise<SavedProblem> {
  const { language, organizationId, summary, title } = request;

  return prisma.$transaction(async (tx) => {
    const lockKey = `${organizationId}:${language}`;

    await tx.$queryRaw(
      sql`SELECT pg_advisory_xact_lock(${PROBLEM_LOCK_NAMESPACE}::int, hashtext(${lockKey}))::text`,
    );

    if ((await findLatestProblemId({ language, organizationId }, tx)) !== latestId) {
      return { status: "searchAgain" };
    }

    const problem = await tx.brandProblem.create({
      data: {
        ...toProvenanceData(reading.provenance),
        answerable: courseId !== null || reading.need.outcome === "helps",
        courseId,
        identityKey: getProblemIdentityKey(title),
        language,
        organizationId,
        products: { create: toProblemProducts(reading) },
        summary,
        title,
      },
    });

    return { problemId: problem.id, status: "saved" };
  });
}

function toProblemProducts({ products }: Pick<RequestReading, "products">) {
  return products.map(({ line, productId }, position) => ({ line, position, productId }));
}

/**
 * What a search matched a new need with: a problem people brought before, or a course on the
 * company's page, which the need is saved as leading to.
 */
export async function joinMatch({
  matchId,
  ...input
}: { matchId: string } & Parameters<typeof saveProblem>[0]): Promise<SavedProblem> {
  const course = await prisma.academyCourse.findUnique({ where: { courseId: matchId } });

  if (course) {
    return saveProblem({ ...input, courseId: matchId });
  }

  await linkHelpingProducts({ problemId: matchId, reading: input.reading });
  return { problemId: matchId, status: "saved" };
}

/**
 * A problem no one had read with the company's products, such as a page's suggestion or one from its
 * tickets, or that nothing solved until now, gets what helps with it from this reading.
 */
export async function linkHelpingProducts({
  problemId: matchedId,
  reading,
}: {
  problemId: string;
  reading: RequestReading;
}): Promise<void> {
  if (reading.need.outcome !== "helps" || reading.isPersonal) {
    return;
  }

  const problemId = await findAnsweringProblemId(matchedId);

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.brandProblem.updateMany({
      data: { answerable: true },
      where: { OR: [{ answerable: false }, { products: { none: {} } }], id: problemId },
    });

    if (count > 0) {
      await tx.brandProblemProduct.createMany({
        data: toProblemProducts(reading).map((product) => ({ ...product, problemId })),
        skipDuplicates: true,
      });
    }
  });
}
