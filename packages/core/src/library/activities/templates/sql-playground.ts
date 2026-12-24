import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  explanationSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, codeSchema, identifierSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { NOT_RUN, fillGap, gapIssues, gapSteps, writtenGapSteps } from "./_utils/gap-steps";
import { answerCapacityIssues, duplicateIssues, issue } from "./_utils/template-helpers";

const COLUMNS_TARGET = 6;
const ROWS_TARGET = 30;
const TABLES_TARGET = 3;
const MISTAKES_TARGET = 4;
const CELL_TARGET = 60;

const cellSchema = z.union([aimForCharacters(z.string(), CELL_TARGET), z.number(), z.null()]);

const columnTypeSchema = z.enum(["integer", "real", "text"]);

const sqlTablesSchema = z
  .array(
    z
      .object({
        columns: z
          .array(z.object({ name: identifierSchema, type: columnTypeSchema }).strict())
          .min(1)
          .describe(aimForItems(COLUMNS_TARGET)),
        name: identifierSchema,
        rows: z.array(z.array(cellSchema)).min(1).describe(aimForItems(ROWS_TARGET)),
      })
      .strict(),
  )
  .min(1)
  .describe(aimForItems(TABLES_TARGET));

const queryRowsSchema = z
  .strictObject({ columns: z.array(z.string()), rows: z.array(z.array(cellSchema)) })
  .meta({ id: "QueryRows" });

const sqlFields = z
  .object({
    example: z.strictObject({ code: codeSchema, shows: queryRowsSchema.optional() }).optional(),
    expected: z
      .object({
        columns: z.array(labelSchema).min(1).describe(aimForItems(COLUMNS_TARGET)),
        orderMatters: z.boolean(),
        rows: z.array(z.array(cellSchema)).describe(aimForItems(ROWS_TARGET)),
      })
      .strict(),
    free: promptSchema.optional(),
    mistakes: z
      .array(z.object({ feedback: explanationSchema, mistake: optionTextSchema }).strict())
      .describe(aimForItems(MISTAKES_TARGET)),
    solution: codeSchema,
    steps: gapSteps(codeSchema, queryRowsSchema).optional(),
    tables: sqlTablesSchema,
  })
  .strict();

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the tables first, then what's asked of them. */

/** A query that grows one piece at a time. Its rows come from running it, never from the writer. */
const writtenQuery = z
  .strictObject({
    tables: sqlTablesSchema.describe(
      "Small enough to read on a phone: one or two tables of two to four columns and two to four rows.",
    ),
    example: z
      .strictObject({ code: codeSchema })
      .describe(
        "One SELECT that already works and uses the lesson's idea once. The opening tells what it asks for and for whom.",
      ),
    steps: writtenGapSteps(codeSchema).describe(
      "Each step's code is one SELECT. The next grows from it.",
    ),
    free: promptSchema.describe(
      "One sentence that hands the finished query over and suggests one small change, by what a person would see.",
    ),
  })
  .transform((written) => {
    const last = written.steps.at(-1);

    return {
      ...written,
      expected: { columns: [NOT_RUN], orderMatters: false, rows: [] },
      mistakes: [],
      solution: fillGap(last?.code ?? "", last?.answer ?? []),
    };
  });

/* oxlint-enable eslint/sort-keys */

function cellFits(
  cell: z.output<typeof cellSchema>,
  type: z.output<typeof columnTypeSchema>,
): boolean {
  if (cell === null) {
    return true;
  }

  if (type === "text") {
    return typeof cell === "string";
  }

  return typeof cell === "number" && (type === "real" || Number.isInteger(cell));
}

function sqlIssues(fields: z.output<typeof sqlFields>) {
  const columns = fields.tables.reduce((total, table) => total + table.columns.length, 0);

  return [
    ...gapIssues(fields.steps),
    ...answerCapacityIssues({ count: columns, path: "fields.tables", what: "columns in a row" }),
    ...duplicateIssues(
      fields.tables.map((table) => table.name),
      "fields.tables",
      "Table",
    ),
    ...fields.tables.flatMap((table, index) =>
      table.rows.some(
        (row) =>
          row.length !== table.columns.length ||
          row.some((cell, column) => !cellFits(cell, table.columns[column]?.type ?? "text")),
      )
        ? [
            issue(
              "inconsistentFields",
              `fields.tables.${index}.rows`,
              "A row doesn't fit the columns",
            ),
          ]
        : [],
    ),
    ...(fields.expected.rows.some((row) => row.length !== fields.expected.columns.length)
      ? [
          issue(
            "inconsistentFields",
            "fields.expected.rows",
            "An expected row doesn't fit the columns",
          ),
        ]
      : []),
  ];
}

export const sqlPlaygroundTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "A query over small tables that grows on the screen, one piece at a time, and really runs (SQLite): the learner picks the missing piece and sees the rows it returns. For writing SQL, even on first use. The brief says who needs what from which table, the lesson's move and the mistake that tempts.",
  expected: (fields) => ({
    columns: fields.expected.columns,
    kind: "rows",
    orderMatters: fields.expected.orderMatters,
    rows: fields.expected.rows,
  }),
  fields: sqlFields,
  id: "sqlPlayground",
  needsData: true,
  presentation: {
    exercise:
      "The opening over the tables and the example query, with one button that runs it. Then one screen per step: its `tell`, the tables, the query with one gap, its `ask` and the pieces to press. Then the explanation and `free` over the finished query, to edit and run.",
    result: "The rows the query returns with that piece in, right or wrong, and the piece's line.",
  },
  verify: (fields) => sqlIssues(fields),
  writtenFields: writtenQuery,
});
