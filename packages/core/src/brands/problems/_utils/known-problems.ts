import { prisma } from "@zoonk/db";
import { type RequestReading } from "../problem-request";

/** What fits a prompt, the needs most people have first; the search finds any other. */
const MAX_KNOWN_PROBLEMS = 150;

export type ProblemScope = { language: string; organizationId: string };

/**
 * The needs people brought, in the words everyone reads, for a reading to recognize one more of. The
 * page's own suggestions stay out: they're wider than one need, and a reading that saw them sent
 * "put my static site online" to lessons on building a portfolio. The search and its judge reach them.
 */
export function listKnownProblems({ language, organizationId }: ProblemScope) {
  return prisma.orm.public.BrandProblem.where({ language, organizationId, starterPosition: null })
    .orderBy([(problem) => problem.onboardingDrafts.count().desc(), (problem) => problem.id.asc()])
    .limit(MAX_KNOWN_PROBLEMS)
    .select("answerable", "id", "title")
    .include("products", (products) => products.count())
    .all();
}

type KnownProblem = Awaited<ReturnType<typeof listKnownProblems>>[number];

/**
 * The problem the reading recognized. A refused request has none, and one that's personal joins only
 * a problem that lacks nothing, since what this reading says about it can't be shared.
 */
export function findRecognized({
  isPersonal,
  outcome,
  problem,
}: {
  isPersonal: boolean;
  outcome: RequestReading["need"]["outcome"];
  problem: KnownProblem | undefined;
}): string | null {
  const asks = outcome === "helps" || outcome === "beyond";
  const isWhole = Boolean(problem?.answerable && problem.products > 0);

  return problem && asks && (!isPersonal || isWhole) ? problem.id : null;
}
