import { found, queryRows, sql } from "@zoonk/db";
import { z } from "zod";
import { listMergeSteps } from "../../brands/problems/_utils/merged-problems";
import { idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";

const problemFields = { mergedIntoId: idSchema.nullable(), onPage: z.boolean() };

export const problemSet = sharedRowHandler({
  audience: "company",
  fields: problemFields,
  load: async (db, id) => {
    const row = await db.orm.public.BrandProblem.where({ id }).first();

    return (
      row && {
        row: { mergedIntoId: row.mergedIntoId, onPage: row.publishedAt !== null },
        unit: { id, kind: "brandProblem" },
      }
    );
  },
  model: "BrandProblem",
  named: (values) => values.mergedIntoId,
  rules:
    "mergedIntoId merges a problem into another that says the same in other words: both then count as one, and nobody's plan or course changes. null takes it out again. Both must be in the same language. onPage puts a problem a visitor brought on the company's page and in its search, where everyone reads its title, or takes it off. One written with the page is always there.",
  table: sql`brand_problems`,
  validate: async (_row, next, { db, id }) => {
    const into = problemFields.mergedIntoId.parse(next.mergedIntoId);

    if (into === null) {
      return null;
    }

    const { language, organizationId } = await db.orm.public.BrandProblem.where({
      id,
    }).firstOrThrow();

    // Two merges at once can each look fine and together make a circle, so a company's go one by one.
    await queryRows(
      sql`
      SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE
    `,
      {},
      db,
    );

    const target = await db.orm.public.BrandProblem.where({
      id: into,
      language,
      organizationId,
    }).first();

    if (!target) {
      return "mergedIntoId names a problem of the same company, in the same language.";
    }

    const steps = await listMergeSteps(into, db);
    return steps.includes(id) ? "That problem is already part of this one." : null;
  },
  write: (tx, id, values, { now }) => {
    const { onPage, ...data } = z.object(problemFields).partial().parse(values);

    return found(
      tx.orm.public.BrandProblem.where({ id }).updateAll({
        ...data,
        ...(onPage !== undefined && { publishedAt: onPage ? now : null }),
      }),
    );
  },
});
