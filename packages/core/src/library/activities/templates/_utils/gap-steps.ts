import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { explanationSchema, promptSchema } from "../../../steps/contract/content-schemas";
import { aimForItems } from "../../activity-schemas";
import { type ActivityIssue } from "../../define-activity-template";
import { issue } from "./template-helpers";

/** Marks the part of a program, a query or a pattern the learner puts in. */
export const GAP = "____";

/** What a run fills in. Nothing with it still there is published. */
export const NOT_RUN = "…";

const PIECE_TARGET = 40;
const MAX_PIECES = 3;
const MAX_OTHERS = 3;
const STEPS_TARGET = 4;

const pieceSchema = aimForCharacters(
  z
    .string()
    .min(1)
    .regex(/^[^\r\n]+$/u),
  PIECE_TARGET,
);

/** `TShown` is what running it shows: a program's output or a query's rows. Publishing fills it in. */
export function gapSteps<TCode extends z.ZodType<string>, TShown extends z.ZodType>(
  code: TCode,
  shown: TShown,
) {
  return z
    .array(
      z.strictObject({
        answer: z.array(pieceSchema).min(1).max(MAX_PIECES),
        ask: promptSchema,
        code,
        others: z
          .array(
            z.strictObject({ line: explanationSchema, shows: shown.optional(), text: pieceSchema }),
          )
          .min(1)
          .max(MAX_OTHERS),
        shows: shown.optional(),
        tell: explanationSchema,
        why: explanationSchema,
      }),
    )
    .min(1);
}

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what's missing, then the piece, then why. */

/** The steps as a writer gives them, with nothing about what a run shows. */
export function writtenGapSteps<TCode extends z.ZodType<string>>(code: TCode) {
  return z
    .array(
      z.strictObject({
        answer: z
          .array(pieceSchema)
          .min(1)
          .max(MAX_PIECES)
          .describe(
            "The missing part as pieces to press in order, joined as they're written, spaces included. Most steps need one.",
          ),
        ask: promptSchema.describe("One short instruction or question. Aim for 30 characters."),
        code: code.describe(
          `Everything there is at this step, with the missing part written once as ${GAP}.`,
        ),
        others: z
          .array(
            z.strictObject({
              text: pieceSchema,
              line: explanationSchema.describe(
                "What a person would see with this piece in, in one sentence. Never the right answer.",
              ),
            }),
          )
          .min(1)
          .max(MAX_OTHERS)
          .describe("Wrong pieces somebody could really pick."),
        tell: explanationSchema.describe(
          "One or two short sentences: what it does now, and what's missing, by what a person sees. Never how to write it.",
        ),
        why: explanationSchema.describe("One sentence on why the right piece works."),
      }),
    )
    .min(2)
    .describe(aimForItems(STEPS_TARGET));
}

/* oxlint-enable eslint/sort-keys */

export type GapStep = {
  answer: string[];
  ask: string;
  code: string;
  others: { line: string; text: string }[];
  tell: string;
  why: string;
};

export function fillGap(code: string, pieces: readonly string[]): string {
  return code.replace(GAP, () => pieces.join(""));
}

/** The line a program's gap is on, counted from 1. */
export function gapLine(code: string): number {
  return code.slice(0, code.indexOf(GAP)).split("\n").length;
}

export function gapIssues(steps: readonly GapStep[] = []): ActivityIssue[] {
  return steps.flatMap(({ answer, code, others }, index) => {
    const path = `fields.steps.${index}`;
    const right = answer.join("");

    return [
      code.split(GAP).length !== 2 &&
        issue("inconsistentFields", `${path}.code`, `Write the missing part once, as ${GAP}`),
      others.some(({ text }) => text === right || answer.includes(text)) &&
        issue("inconsistentFields", `${path}.others`, "A wrong piece is the same as a right one"),
      new Set(answer).size !== answer.length &&
        issue(
          "inconsistentFields",
          `${path}.answer`,
          "Two pieces read the same, so nobody can tell which comes next. Write more of the code for them, or join pieces",
        ),
      new Set(others.map(({ text }) => text)).size !== others.length &&
        issue("inconsistentFields", `${path}.others`, "A wrong piece is listed twice"),
    ].filter((item) => item !== false);
  });
}
