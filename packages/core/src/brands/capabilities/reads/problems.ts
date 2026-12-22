import "server-only";
import { prisma, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import {
  CUSTOMER_TEXT_KEY,
  CUSTOMER_TEXT_NOTICE,
  customerNoticeSchema,
} from "../_utils/customer-text";
import { afterSchema, nextSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const MONTH_DAYS = 30;
const YEAR_DAYS = 366;

const daysInput = z
  .int()
  .min(1)
  .max(YEAR_DAYS)
  .default(MONTH_DAYS)
  .meta({ description: "How many days back to count; 7 for this week" });

const problemFields = {
  courseId: z.uuid().nullable().meta({ description: "The course that answers it" }),
  id: z.uuid(),
  language: z.string(),
  people: z.int().meta({ description: "People who brought it in those days" }),
  summary: z.string(),
  tickets: z.int().meta({ description: "Support tickets about it, ever" }),
  title: z.string().meta({ description: "In general words, never one person's" }),
};

type ProblemRow = {
  courseId: string | null;
  id: string;
  language: string;
  people: number;
  summary: string;
  tickets: number;
  title: string;
};

function findProblems({
  answered,
  days,
  id,
  organizationId,
  skip,
  take,
}: {
  answered?: boolean;
  days: number;
  id?: string;
  organizationId: string;
  skip: number;
  take: number;
}) {
  const since = new Date(Date.now() - days * MS_PER_DAY);
  const company = sql`${organizationId}::uuid`;

  return prisma.$queryRaw<ProblemRow[]>(sql`
    SELECT problem.id::text AS id, problem.title, problem.summary, problem.language,
      problem.ticket_count AS tickets, course.id::text AS "courseId",
      (SELECT count(*) FROM (
        SELECT draft.user_id FROM onboarding_drafts draft
          WHERE draft.brand_problem_id = problem.id AND draft.organization_id = ${company} AND draft.created_at >= ${since}
        UNION SELECT goal.user_id FROM goals goal
          WHERE goal.brand_problem_id = problem.id AND goal.organization_id = ${company} AND goal.created_at >= ${since}
      ) asked)::int AS people
    FROM brand_problems problem
    LEFT JOIN courses course ON course.id = problem.course_id AND course.archived_at IS NULL
    WHERE problem.organization_id = ${company}
      ${id ? sql`AND problem.id = ${id}::uuid` : sql``}
      ${answered === undefined ? sql`` : sql`AND (course.id IS NOT NULL) = ${answered}`}
    ORDER BY people DESC, tickets DESC, problem.id DESC
    LIMIT ${take} OFFSET ${skip}`);
}

export const listProblems = defineCapability({
  command: "problems",
  description:
    "What customers struggle with, the most common first: each problem in general words, with how many people brought it and whether a course answers it. Use days: 7 for this week and answered: false for the ones that still need a course.",
  effect: "read",
  input: z.strictObject({
    after: afterSchema,
    answered: z.boolean().optional().meta({ description: "Leave it out for both" }),
    days: daysInput,
  }),
  name: "list_problems",
  output: z.object({ next: nextSchema, problems: z.array(z.object(problemFields)) }),
  path: "/problems",
  role: "member",
  run: async ({ organizationId }, { after, answered, days }) => {
    const found = await findProblems({ answered, days, organizationId, ...readPage(after) });
    const { next, rows } = toPage(found, after);
    return { data: { next, problems: rows }, status: "ok" };
  },
  title: "Problems",
});

export const getProblem = defineCapability({
  command: "problem",
  description:
    "One problem: the products that help with it, and what people wrote, from those who agreed the company sees it.",
  effect: "read",
  input: z.strictObject({ after: afterSchema, days: daysInput, problemId: z.uuid() }),
  name: "get_problem",
  output: z.object({
    ...problemFields,
    next: nextSchema,
    notice: customerNoticeSchema,
    products: z.array(z.object({ id: z.uuid(), line: z.string(), name: z.string() })),
    wrote: z.array(
      z.object({
        [CUSTOMER_TEXT_KEY]: z.object({ name: z.string(), words: z.string() }),
        at: z.iso.datetime(),
        personId: z.uuid(),
      }),
    ),
  }),
  path: "/problems/{problemId}",
  role: "member",
  run: async ({ organizationId }, { after, days, problemId }) => {
    const [problem] = await findProblems({ days, id: problemId, organizationId, skip: 0, take: 1 });

    if (!problem) {
      return { message: "Nothing of yours has that id.", status: "notFound" };
    }

    const [products, drafts] = await Promise.all([
      prisma.brandProblemProduct.findMany({
        include: { product: { select: { name: true } } },
        orderBy: { position: "asc" },
        where: { problemId, product: { archivedAt: null } },
      }),
      prisma.onboardingDraft.findMany({
        include: { user: { select: { name: true } } },
        orderBy: { id: "desc" },
        where: {
          brandProblemId: problemId,
          createdAt: { gte: new Date(Date.now() - days * MS_PER_DAY) },
          organizationId,
          prompt: { not: "" },
          user: { brandPeople: { some: { consentedAt: { not: null }, organizationId } } },
        },
        ...readPage(after),
      }),
    ]);

    const { next, rows } = toPage(drafts, after);

    return {
      data: {
        ...problem,
        next,
        notice: CUSTOMER_TEXT_NOTICE,
        products: products.map(({ line, product, productId }) => ({
          id: productId,
          line,
          name: product.name,
        })),
        wrote: rows.map((draft) => ({
          [CUSTOMER_TEXT_KEY]: { name: draft.user.name, words: draft.prompt },
          at: draft.createdAt.toISOString(),
          personId: draft.userId,
        })),
      },
      status: "ok",
    };
  },
  title: "Problem",
});
