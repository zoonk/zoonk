import { z } from "zod";
import { activityAnswerSchema } from "../activity-answer-schema";
import { processIconNames } from "../process-icons";

export const richText = z.string();

/** Shown as it's written: code, a program's output, or a text whose parts are marked by offset. */
const plainText = z.string();

const partStateSchema = z
  .enum(["dim", "done", "now", "plain", "wrong"])
  .meta({
    description:
      "`now` is what to look at, `done` is settled, `wrong` is what a miss put there, `dim` is out of play",
    id: "GuidePartState",
  });

export type GuidePartState = z.infer<typeof partStateSchema>;

const amountsBlock = z
  .object({
    bars: z.array(
      z
        .object({
          label: richText,
          state: partStateSchema.meta({
            description: "`now` marks how far the bar is from the line",
          }),
          value: z.number(),
        })
        .meta({ id: "GuideAmount" }),
    ),
    kind: z.literal("amounts"),
    limit: z
      .object({ label: richText, value: z.number() })
      .nullable()
      .meta({ description: "What every bar is compared with, drawn as a line across them" }),
    unit: z.string().nullable(),
  })
  .meta({ id: "GuideAmounts" });

const factsBlock = z
  .object({
    facts: z.array(
      z
        .object({ label: richText, state: partStateSchema, value: richText })
        .meta({ id: "GuideFact" }),
    ),
    kind: z.literal("facts"),
  })
  .meta({
    description: "One case as a short record: what each thing is, beside it",
    id: "GuideFacts",
  });

const rowsBlock = z
  .object({
    join: z
      .enum(["arrow", "none", "number"])
      .meta({
        description:
          "How a row follows the one before it. A row alone, joined by `none`, is what the turn is about, drawn large",
      }),
    kind: z.literal("rows"),
    rows: z.array(
      z
        .object({
          icon: z.enum(processIconNames).nullable(),
          id: z.string(),
          note: richText.nullable().meta({ description: "Said under the row's text" }),
          state: partStateSchema,
          text: richText.nullable().meta({ description: "Null while the row is still to fill" }),
        })
        .meta({ id: "GuideRow" }),
    ),
  })
  .meta({ id: "GuideRows" });

const tableBlock = z
  .object({
    columns: z.array(
      z
        .object({ id: z.string(), state: partStateSchema, text: richText })
        .meta({ id: "GuideColumn" }),
    ),
    id: z.string(),
    isCode: z.boolean().meta({ description: "The table's words are names in a program" }),
    kind: z.literal("table"),
    rows: z.array(
      z.array(
        z
          .object({
            id: z.string(),
            isNumber: z.boolean(),
            state: partStateSchema,
            text: richText.nullable().meta({ description: "Null while the cell is still to fill" }),
          })
          .meta({ id: "GuideCell" }),
      ),
    ),
    state: partStateSchema,
    title: richText.nullable(),
  })
  .meta({ id: "GuideTable" });

const codeLineSchema = z
  .object({
    gap: z
      .object({
        at: z.int().nonnegative().meta({ description: "UTF-16 offset in `text`" }),
        text: z.string().nullable().meta({ description: "Null while the gap is still to fill" }),
      })
      .nullable(),
    state: partStateSchema,
    text: z.string().meta({ description: "The line without what goes in its gap" }),
  })
  .meta({ id: "GuideCodeLine" });

const codeBlock = z
  .object({
    kind: z.literal("code"),
    label: z.string().nullable(),
    language: z.string(),
    lines: z.array(codeLineSchema),
    values: z.array(
      z
        .object({ name: z.string(), state: partStateSchema, value: z.string().nullable() })
        .meta({ description: "What a name holds now. Null before it's set", id: "GuideValue" }),
    ),
  })
  .meta({ id: "GuideCode" });

const screenBlock = z
  .object({ kind: z.literal("screen"), label: z.string().nullable(), lines: z.array(plainText) })
  .meta({ description: "What the person using a program sees", id: "GuideScreen" });

const passageBlock = z
  .object({
    author: z.string().nullable(),
    kind: z.literal("passage"),
    marks: z.array(
      z
        .object({
          end: z.int().nonnegative(),
          id: z.string(),
          start: z.int().nonnegative(),
          state: partStateSchema,
        })
        .meta({ description: "A part of `text`, by UTF-16 offsets", id: "GuidePassageMark" }),
    ),
    text: plainText.meta({ description: "Never rich text, so the marks' offsets hold" }),
    title: z.string().nullable(),
  })
  .meta({ id: "GuidePassage" });

const pictureBlock = z
  .object({ kind: z.literal("picture") })
  .meta({ description: "The step's own picture", id: "GuidePicture" });

const toolBlock = z
  .object({
    answer: activityAnswerSchema.nullable(),
    explores: z
      .boolean()
      .meta({
        description:
          "Drawn as an explanation's tool is: nothing asked, and what has one right end is there",
      }),
    fields: z
      .record(z.string(), z.unknown())
      .nullable()
      .meta({ description: "The template's fields for this turn. Null for the activity's own" }),
    kind: z.literal("tool"),
    work: z
      .record(z.string(), z.string())
      .meta({ description: "Where the tool stands, by the keys its saved work uses" }),
  })
  .meta({ description: "The template's own drawing", id: "GuideTool" });

export const blockSchema = z
  .discriminatedUnion("kind", [
    amountsBlock,
    codeBlock,
    factsBlock,
    passageBlock,
    pictureBlock,
    rowsBlock,
    screenBlock,
    tableBlock,
    toolBlock,
  ])
  .meta({ id: "GuideBlock" });

export type GuideBlock = z.infer<typeof blockSchema>;
