import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_INPUT_LINES, MAX_INPUT_LINE_LENGTH } from "../programs/program-input";
import { MAX_CODE_BYTES } from "../programs/program-languages";
import { MAX_PROGRAM_OUTPUT_LENGTH, MAX_QUERY_ROWS } from "../programs/program-limits";

const MAX_LINE_LENGTH = 2000;
const MAX_HINT_LENGTH = 2000;
const MAX_ERROR_LENGTH = 2000;
const MAX_EDITED_LINES = 200;
const MAX_COLUMNS = 50;

const cellSchema = z.union([z.string().max(MAX_PROGRAM_OUTPUT_LENGTH), z.number(), z.null()]);

const codeWorkSchema = z
  .object({
    edits: z
      .array(
        z
          .object({ line: z.number().int().positive(), text: z.string().max(MAX_LINE_LENGTH) })
          .strict(),
      )
      .max(MAX_EDITED_LINES)
      .meta({ description: "The learner's text for each editable line they changed" }),
    input: z
      .array(z.string().max(MAX_INPUT_LINE_LENGTH))
      .max(MAX_INPUT_LINES)
      .meta({ description: "The lines the program reads, as the learner left them" }),
    kind: z.literal("code"),
    run: z
      .object({
        error: z.string().max(MAX_ERROR_LENGTH).nullable(),
        output: z.string().max(MAX_PROGRAM_OUTPUT_LENGTH),
        readLines: z
          .number()
          .int()
          .min(0)
          .nullable()
          .meta({ description: "Whole input lines the run read, when its runtime counts them" }),
        stop: z
          .enum(["done", "error", "timeout", "tooMuchOutput"])
          .optional()
          .meta({
            description: "How the run ended; absent means it finished, or `error` says why not",
          }),
      })
      .strict()
      .nullable()
      .meta({ description: "The last run of this exact code and input; null when edited since" }),
  })
  .strict();

const sqlWorkSchema = z
  .object({
    kind: z.literal("sql"),
    query: z.string().max(MAX_CODE_BYTES),
    run: z
      .object({
        columns: z.array(z.string().max(MAX_LINE_LENGTH)).max(MAX_COLUMNS),
        error: z.string().max(MAX_ERROR_LENGTH).nullable(),
        rows: z.array(z.array(cellSchema).max(MAX_COLUMNS)).max(MAX_QUERY_ROWS),
      })
      .strict()
      .nullable()
      .meta({ description: "The last run of this exact query; null when edited since" }),
  })
  .strict();

export const activityHintInputSchema = z
  .object({
    previousHint: z
      .string()
      .max(MAX_HINT_LENGTH)
      .optional()
      .meta({ description: "The hint the learner already got on this screen, if any" }),
    requestId: uuidSchema().meta({
      description: "A new id per tap; repeating one returns `alreadyAsked` without a new hint",
    }),
    work: z.discriminatedUnion("kind", [codeWorkSchema, sqlWorkSchema]),
  })
  .strict()
  .meta({ id: "ActivityHintRequest" });

const activityHintFocusSchema = z
  .object({
    index: z
      .number()
      .int()
      .positive()
      .meta({
        description:
          "1-based: the program's line number, the input line, or the expected result's row",
      }),
    kind: z.enum(["line", "input", "outputRow"]),
  })
  .strict()
  .meta({ id: "ActivityHintFocus" });

export const activityHintSchema = z
  .object({
    focus: activityHintFocusSchema
      .nullable()
      .meta({
        description: "The one place the hint is about, already checked against the exercise",
      }),
    text: z.string(),
  })
  .strict()
  .meta({ id: "ActivityHint" });

export type ActivityHintInput = z.infer<typeof activityHintInputSchema>;
export type ActivityHintWorkInput = ActivityHintInput["work"];
export type ActivityHint = z.infer<typeof activityHintSchema>;
