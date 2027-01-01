import "server-only";
import { db, sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { OFFERED_PRODUCT } from "../../problems/_utils/answered-problem";
import {
  type AskedProblem,
  MOST_ASKED,
  askedProblems,
  countedProblems,
} from "../../problems/_utils/asked-problems";
import { problemRoots } from "../../problems/_utils/merged-problems";
import {
  CUSTOMER_TEXT_KEY,
  CUSTOMER_TEXT_NOTICE,
  customerNoticeSchema,
} from "../_utils/customer-text";
import { NOT_FOUND } from "../_utils/not-found";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const problemFields = {
  [CUSTOMER_TEXT_KEY]: z
    .object({ words: z.string() })
    .nullable()
    .meta({ description: "What a visitor of the page typed, or null when `title` says it" }),
  asks: z.int().meta({ description: "Times visitors sent it from the company's page" }),
  courseId: uuidSchema().nullable().meta({ description: "The course that answers it" }),
  id: uuidSchema(),
  language: z.string(),
  tickets: z
    .int()
    .meta({ description: "Support tickets the company sent about it, and questions it typed" }),
  title: z
    .string()
    .nullable()
    .meta({ description: "In general words. Null when it's in a visitor's own" }),
};

function toProblem({
  asks,
  fromVisitor,
  id,
  language,
  lesson,
  tickets,
  title,
}: AskedProblem): z.infer<z.ZodObject<typeof problemFields>> {
  return {
    [CUSTOMER_TEXT_KEY]: fromVisitor ? { words: title } : null,
    asks,
    courseId: lesson?.courseId ?? null,
    id,
    language,
    tickets,
    title: fromVisitor ? null : title,
  };
}

export const listProblems = defineCapability({
  command: "problems",
  description:
    "What people ask the company, the most asked first: what visitors sent from its page, its support tickets and the questions it typed, with the course that answers each. Use answered: false for the ones that still need a lesson.",
  effect: "read",
  input: z.strictObject({
    answered: z.boolean().optional().meta({ description: "Leave it out for both" }),
    page: pageSchema,
  }),
  name: "list_problems",
  output: z.object({
    nextPage: nextPageSchema,
    notice: customerNoticeSchema,
    problems: z.array(z.object(problemFields)),
  }),
  path: "/problems",
  role: "member",
  run: async ({ organizationId }, { answered, page }) => {
    const { limit, offset } = readPage(page);

    const found = (
      await db.execute<AskedProblem>(sql`
      SELECT * FROM (${askedProblems(organizationId)}) asked
      ${answered === undefined ? sql`` : sql`WHERE (lesson IS NOT NULL) = ${answered}`}
      ORDER BY ${MOST_ASKED}
      LIMIT ${limit} OFFSET ${offset}`)
    ).rows;

    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        nextPage,
        notice: CUSTOMER_TEXT_NOTICE,
        problems: rows.map((problem) => toProblem(problem)),
      },
      status: "ok",
    };
  },
  summary: "What people ask, most asked first",
  title: "Problems",
});

export const getProblem = defineCapability({
  command: "problem",
  description:
    "One thing people ask the company: how often, the products that help with it and the course that answers it.",
  effect: "read",
  input: z.strictObject({ problemId: uuidSchema() }),
  name: "get_problem",
  output: z.object({
    ...problemFields,
    notice: customerNoticeSchema,
    products: z.array(z.object({ id: uuidSchema(), line: z.string(), name: z.string() })),
    summary: z.string().nullable().meta({ description: "Null when it's in a visitor's own words" }),
  }),
  path: "/problems/{problemId}",
  role: "member",
  run: async ({ organizationId }, { problemId }) => {
    const [[counted], problem] = await Promise.all([
      db
        .execute<AskedProblem>(sql`
        SELECT counted.* FROM (${countedProblems(organizationId)}) counted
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
    ]);

    if (!counted || !problem) {
      return NOT_FOUND;
    }

    const { fromVisitor, id, language, products, summary, title } = problem;

    return {
      data: {
        ...toProblem({ ...counted, fromVisitor, id, language, title }),
        notice: CUSTOMER_TEXT_NOTICE,
        products: products.map(({ line, product, productId }) => ({
          id: productId,
          line,
          name: product.name,
        })),
        summary: fromVisitor ? null : summary,
      },
      status: "ok",
    };
  },
  summary: "One thing people ask, and what answers it",
  title: "Problem",
});
