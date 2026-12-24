import { z } from "zod";
import { labelSchema } from "../../steps/contract/content-schemas";
import { type ActivityCheckKind, aimForItems } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { isClose, issue } from "./_utils/template-helpers";

const VALUES_TARGET = 6;
const MAX_FILLED_CELLS = 9;

const alleleSchema = z.string().regex(/^[A-Za-z]$/u);

const alleleSideSchema = z
  .object({ label: labelSchema, values: z.array(alleleSchema).length(2) })
  .strict();

const numberSideSchema = z
  .object({
    label: labelSchema,
    values: z.array(z.number()).min(1).describe(aimForItems(VALUES_TARGET)),
  })
  .strict();

const numberGrid = { columns: numberSideSchema, rows: numberSideSchema, title: labelSchema };

const combinationGridFields = z.discriminatedUnion("rule", [
  z
    .object({
      columns: alleleSideSchema,
      rows: alleleSideSchema,
      rule: z.literal("alleles"),
      title: labelSchema,
      traits: z.object({ dominant: labelSchema, recessive: labelSchema }).strict(),
    })
    .strict(),
  z.object({ ...numberGrid, rule: z.literal("sum") }).strict(),
  z.object({ ...numberGrid, rule: z.literal("product") }).strict(),
]);

type CombinationGridFields = z.output<typeof combinationGridFields>;

export function genotype(first: string, second: string): string {
  return [first, second].toSorted().join("");
}

export function isDominantPhenotype(cell: string): boolean {
  return cell !== cell.toLowerCase();
}

export function combine(
  fields: CombinationGridFields,
  row: string | number,
  column: string | number,
) {
  if (fields.rule === "alleles") {
    return genotype(String(row), String(column));
  }

  return String(
    fields.rule === "sum" ? Number(row) + Number(column) : Number(row) * Number(column),
  );
}

function gridCells(fields: CombinationGridFields): string[] {
  const columns: readonly (string | number)[] = fields.columns.values;

  return fields.rows.values.flatMap((row: string | number) =>
    columns.map((column) => combine(fields, row, column)),
  );
}

export function cellMatches(cell: string, output: string): boolean {
  if (output === "dominant") {
    return isDominantPhenotype(cell);
  }

  if (output === "recessive") {
    return !isDominantPhenotype(cell);
  }

  if (output.length === 2 && /^[A-Za-z]{2}$/u.test(output)) {
    return cell === genotype(output.charAt(0), output.charAt(1));
  }

  const number = Number(output);
  return Number.isFinite(number) && isClose(Number(cell), number);
}

function defaultOutput(fields: CombinationGridFields): string | null {
  return fields.rule === "alleles" ? "recessive" : null;
}

function shareOf(fields: CombinationGridFields, output: string | null): number | null {
  if (output === null) {
    return null;
  }

  const cells = gridCells(fields);
  return cells.filter((cell) => cellMatches(cell, output)).length / cells.length;
}

export function isFillable(fields: CombinationGridFields): boolean {
  return gridCells(fields).length <= MAX_FILLED_CELLS;
}

function checksFor(fields: CombinationGridFields): readonly ActivityCheckKind[] {
  return isFillable(fields) ? ["interaction", "choice", "numeric"] : ["choice", "numeric"];
}

export const combinationGridTemplate = defineActivityTemplate({
  checks: ["interaction", "choice", "numeric"],
  checksFor,
  description:
    'A grid where every cell combines its row and its column, filled by code: two parents\' alleles (`rule` "alleles", a Punnett square like Mendel\'s peas, one gene and one letter, the uppercase allele dominant, with what each genotype shows in `traits`) or two numbers added or multiplied (`rule` "sum" or "product", like the 36 outcomes of two dice or a times table). On a grid of 9 cells or fewer the learner fills every cell before answering, whatever the check (an interaction check grades the fill itself); a larger grid is shown filled, to read. The computed number is the share of cells (0 to 1) matching `output`: "recessive" (default), "dominant" or a genotype like "Pp" for alleles, a cell value like "7" for numbers. Fills: the title, the rows and columns with their labels and values, the traits for alleles and the check question.',
  expected: (fields) => ({ cells: gridCells(fields), kind: "grid" }),
  fields: combinationGridFields,
  id: "combinationGrid",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the grid with its first squares filled. Then one screen per empty square, at most four: the app's “What goes here?” and three values as answers. Then the check's question under the full grid. A grid of more than 9 squares comes filled: only the question is asked.",
    result: "What the row and the column make together. The full grid.",
  },
  value: (fields, target) => shareOf(fields, target.output ?? defaultOutput(fields)),
  verify: (fields) => {
    if (fields.rule !== "alleles") {
      return gridCells(fields).length < 2
        ? [issue("missingInteraction", "fields", "A grid of one cell has nothing to combine")]
        : [];
    }

    const letters = new Set(
      [...fields.rows.values, ...fields.columns.values].map((allele) => allele.toLowerCase()),
    );

    return letters.size === 1
      ? []
      : [issue("inconsistentFields", "fields.rows", "Both parents must use one gene's letter")];
  },
});
