import { eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { listMergeSteps } from "../../brands/problems/_utils/merged-problems";
import { idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";

const problemFields = { mergedIntoId: idSchema.nullable() };

export const problemSet = sharedRowHandler({
  audience: "company",
  fields: problemFields,
  load: async (db, id) => {
    const row = await db.query.brandProblems.findFirst({ where: { id } });

    return row && { row: { mergedIntoId: row.mergedIntoId }, unit: { id, kind: "brandProblem" } };
  },
  model: "BrandProblem",
  named: (values) => values.mergedIntoId,
  rules:
    "mergedIntoId merges a problem into another that says the same in other words: both then count as one, and nobody's plan or course changes. null takes it out again. Both must be in the same language. What answers a problem goes on the company's page with AcademyCourse.show, by its course.",
  table: "brand_problems",
  validate: async (_row, next, { db, id }) => {
    const into = problemFields.mergedIntoId.parse(next.mergedIntoId);

    if (into === null) {
      return null;
    }

    const { language, organizationId } = foundRow(
      await db.query.brandProblems.findFirst({ where: { id } }),
    );

    // Two merges at once can each look fine and together make a circle, so a company's go one by one.
    await db.execute(sql`
      SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE
    `);

    const target = await db.query.brandProblems.findFirst({
      where: { id: into, language, organizationId },
    });

    if (!target) {
      return "mergedIntoId names a problem of the same company, in the same language.";
    }

    const steps = await listMergeSteps(into, db);
    return steps.includes(id) ? "That problem is already part of this one." : null;
  },
  write: (tx, id, values) =>
    tx
      .update(tables.brandProblems)
      .set(z.object(problemFields).partial().parse(values))
      .where(eq(tables.brandProblems.id, id))
      .returning()
      .then(foundRow),
});
