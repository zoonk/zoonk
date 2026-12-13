import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_INPUT_LINES, MAX_INPUT_LINE_LENGTH } from "./program-input";
import { MAX_CODE_BYTES, isCodeTooLong, isSandboxLanguage } from "./program-languages";

export const sandboxLanguageSchema = z
  .string()
  .refine(isSandboxLanguage, "This language does not run on the server");

/** The lines a learner's run sends for the program to read: no line holds a line break. */
const programInputSchema = z
  .array(
    z
      .string()
      .max(MAX_INPUT_LINE_LENGTH)
      .refine((line) => !/[\r\n\0]/u.test(line), "Each input line is one line of text"),
  )
  .max(MAX_INPUT_LINES);

export const codeRunInputSchema = z
  .object({
    code: z
      .string()
      .max(MAX_CODE_BYTES)
      .refine((code) => !isCodeTooLong(code), "Source exceeds 64 KiB in UTF-8"),
    input: programInputSchema
      .optional()
      .describe(
        "The lines the program reads on standard input, in order, each without its line break; after the last one, input ends",
      ),
    language: sandboxLanguageSchema,
    requestId: uuidSchema(),
  })
  .strict();

export type CodeRunInput = z.infer<typeof codeRunInputSchema>;

export const codeRunPhaseSchema = z.object({ phase: z.enum(["starting", "compiling", "running"]) });

export type CodeRunPhase = z.infer<typeof codeRunPhaseSchema>["phase"];

export const codeRunResultSchema = z.object({
  error: z.object({ line: z.number().int().positive().nullable(), message: z.string() }).nullable(),
  errorOutput: z.string(),
  output: z.string(),
  runId: uuidSchema(),
  stop: z.enum(["done", "error", "timeout", "tooMuchOutput", "unavailable"]),
});

export type CodeRunResult = z.infer<typeof codeRunResultSchema>;
