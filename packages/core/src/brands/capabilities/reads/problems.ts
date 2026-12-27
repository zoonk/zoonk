import "server-only";
import { db, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { OFFERED_PRODUCT } from "../../problems/_utils/answered-problem";
import {
  type AskedProblem,
  askedProblems,
  countedProblems,
} from "../../problems/_utils/asked-problems";
import { problemRoots } from "../../problems/_utils/merged-problems";
import { listWords } from "../../problems/_utils/problem-words";
import {
  CUSTOMER_TEXT_KEY,
  CUSTOMER_TEXT_NOTICE,
  customerNoticeSchema,
} from "../_utils/customer-text";
import { NOT_FOUND } from "../_utils/not-found";
import { nextPageSchema, pageSchema, readPage, toNextPage, toPage } from "../_utils/pages";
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
  hasLesson: z.boolean().meta({ description: "A course already answers it" }),
  id: uuidSchema(),
  language: z.string(),
  people: z.int().meta({ description: "People who brought it in those days" }),
  tickets: z.int().meta({ description: "Support tickets about it, ever" }),
  title: z.string().meta({ description: "In general words, never one person's" }),
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * MS_PER_DAY);
}

export const listProblems = defineCapability({
  command: "problems",
  description:
    "What customers struggle with, the most common first: each problem in general words, with how many people brought it and whether a course answers it. Use days: 7 for this week and answered: false for the ones that still need a course.",
  effect: "read",
  input: z.strictObject({
    answered: z.boolean().optional().meta({ description: "Leave it out for both" }),
    days: daysInput,
    page: pageSchema,
  }),
  name: "list_problems",
  output: z.object({ nextPage: nextPageSchema, problems: z.array(z.object(problemFields)) }),
  path: "/problems",
  role: "member",
  run: async ({ organizationId }, { answered, days, page }) => {
    const { limit, offset } = readPage(page);

    const found = (
      await db.execute<AskedProblem>(sql`
      SELECT * FROM (${askedProblems(organizationId, daysAgo(days))}) asked
      ${answered === undefined ? sql`` : sql`WHERE "hasLesson" = ${answered}`}
      ORDER BY people + tickets DESC, id
      LIMIT ${limit} OFFSET ${offset}`)
    ).rows;

    const { nextPage, rows } = toPage(found, page);
    return { data: { nextPage, problems: rows }, status: "ok" };
  },
  summary: "What customers struggle with, most common first",
  title: "Problems",
});

const namedWords = z.object({ name: z.string(), words: z.string() });

export const getProblem = defineCapability({
  command: "problem",
  description:
    "One problem: the products that help with it, the course that answers it, and what people wrote, from those who agreed the company sees it.",
  effect: "read",
  input: z.strictObject({ days: daysInput, page: pageSchema, problemId: uuidSchema() }),
  name: "get_problem",
  output: z.object({
    ...problemFields,
    courseId: uuidSchema().nullable(),
    nextPage: nextPageSchema,
    notice: customerNoticeSchema,
    products: z.array(z.object({ id: uuidSchema(), line: z.string(), name: z.string() })),
    summary: z.string(),
    wrote: z
      .array(
        z.object({ [CUSTOMER_TEXT_KEY]: namedWords, at: z.iso.datetime(), personId: uuidSchema() }),
      )
      .meta({ description: "Each person's latest words, the newest first" }),
  }),
  path: "/problems/{problemId}",
  role: "member",
  run: async ({ organizationId }, { days, page, problemId }) => {
    const [[counted], problem, { pages, words }] = await Promise.all([
      db
        .execute<AskedProblem>(sql`
        SELECT counted.* FROM (${countedProblems(organizationId, daysAgo(days))}) counted
        JOIN (${problemRoots(organizationId)}) root ON root.root_id = counted.id
        WHERE root.id = ${problemId}::uuid`)
        .then(({ rows }) => rows),
      db.query.brandProblems.findFirst({
        where: { id: problemId, organizationId },
        with: {
          products: {
            orderBy: { position: "asc" },
            where: OFFERED_PRODUCT,
            with: { product: { columns: { name: true } } },
          },
        },
      }),
      listWords({ organizationId, page, problemId }),
    ]);

    if (!problem) {
      return NOT_FOUND;
    }

    return {
      data: {
        courseId: problem.courseId,
        hasLesson: counted?.hasLesson ?? false,
        id: problem.id,
        language: problem.language,
        nextPage: toNextPage({ page, pages }),
        notice: CUSTOMER_TEXT_NOTICE,
        people: counted?.people ?? 0,
        products: problem.products.map(({ line, product, productId }) => ({
          id: productId,
          line,
          name: product.name,
        })),
        summary: problem.summary,
        tickets: counted?.tickets ?? 0,
        title: problem.title,
        wrote: words.map(({ askedAt, person, words: wrote }) => ({
          [CUSTOMER_TEXT_KEY]: { name: person.name, words: wrote },
          at: askedAt,
          personId: person.id,
        })),
      },
      status: "ok",
    };
  },
  summary: "One problem, and what people wrote about it",
  title: "Problem",
});
