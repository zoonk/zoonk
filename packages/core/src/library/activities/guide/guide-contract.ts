import { z } from "zod";
import { blockSchema, richText } from "./guide-blocks";

export type { GuideBlock, GuidePartState } from "./guide-blocks";

const sceneSchema = z
  .array(blockSchema)
  .meta({ description: "What the turn draws, from top to bottom" });

const line = richText.meta({ description: "One sentence about this press" });
const rightLine = line.nullable().meta({ description: "Null when a right press needs no reason" });

const optionSchema = z
  .object({
    id: z.string(),
    isCorrect: z.boolean(),
    line: rightLine,
    scene: sceneSchema
      .nullable()
      .meta({ description: "What the turn draws once this is pressed. Null when nothing changes" }),
    text: richText,
  })
  .meta({ id: "GuideOption" });

export type GuideOption = z.infer<typeof optionSchema>;

const moveSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        after: sceneSchema.nullable().meta({ description: "What pressing Listen or Run draws" }),
        kind: z.literal("look"),
        press: z
          .enum(["continue", "listen", "run"])
          .meta({
            description:
              "Run and Listen are pressed once, and then the turn goes on. Listen sounds the keys in the tool's `work.pressed`, as every right press on a keyboard does",
          }),
      })
      .meta({ description: "Nothing to answer", id: "GuideLook" }),
    z
      .object({
        isCode: z.boolean().meta({ description: "The options are code, not rich text" }),
        kind: z.literal("pick"),
        options: z.array(optionSchema),
      })
      .meta({ id: "GuidePick" }),
    z
      .object({
        kind: z.literal("build"),
        line: rightLine,
        order: z
          .array(
            z
              .object({
                id: z.string(),
                scene: sceneSchema.meta({ description: "What the turn draws with this in place" }),
              })
              .meta({ id: "GuidePlacedPiece" }),
          )
          .min(1)
          .meta({ description: "The right pieces, as they're pressed" }),
        pieces: z
          .array(z.object({ id: z.string(), line, text: z.string() }).meta({ id: "GuidePiece" }))
          .meta({ description: "Parts of a line of code, in the order they're offered" }),
      })
      .meta({ id: "GuideBuild" }),
    z
      .object({
        elsewhere: line,
        kind: z.literal("tap"),
        need: z.int().positive().meta({ description: "How many right places finish the turn" }),
        places: z
          .array(optionSchema)
          .meta({
            description:
              "Parts of the drawing. A block's part goes by the id the block gives it. A tool's part is what a press adds to or takes from the canvas's saved work or selection: a key's pitch, a region's id. `text` names the part for a screen reader",
          }),
      })
      .meta({
        description: "A right place is drawn `done` once pressed, and a wrong one `wrong`",
        id: "GuideTap",
      }),
    z
      .object({
        answer: z.number(),
        control: z
          .string()
          .meta({
            description: "The tool's own control, by its name. The others stay where they are",
          }),
        kind: z.literal("set"),
        line: rightLine,
        right: z
          .object({ from: z.number(), to: z.number() })
          .meta({
            description:
              "Where the control rests to finish the turn. It rests once it stays there for 450 ms",
            id: "GuideRange",
          }),
      })
      .meta({ id: "GuideSet" }),
    z
      .object({
        accepts: z
          .object({
            also: z
              .array(z.number())
              .meta({ description: "Roundings of the answer that count, only as they're written" }),
            value: z.number(),
            within: z
              .number()
              .nonnegative()
              .meta({ description: "How far from `value` still counts" }),
          })
          .meta({ id: "GuideNumber" }),
        after: sceneSchema
          .nullable()
          .meta({ description: "What the turn draws once it's right. Null when nothing changes" }),
        kind: z.literal("type"),
        label: richText,
        line: rightLine,
        miss: line.nullable(),
        unit: z.string().nullable(),
      })
      .meta({ id: "GuideType" }),
    z
      .object({
        hasGoal: z
          .boolean()
          .meta({ description: "The activity's check grades it. Without one it's free to use" }),
        kind: z.literal("tool"),
      })
      .meta({ description: "The template's own canvas and controls", id: "GuideWholeTool" }),
  ])
  .meta({ id: "GuideMove" });

export type GuideMove = z.infer<typeof moveSchema>;

const turnSchema = z
  .object({
    ask: richText.nullable(),
    id: z.string(),
    move: moveSchema,
    scene: sceneSchema,
    tell: richText.nullable(),
  })
  .meta({ id: "GuideTurn" });

export type GuideTurn = z.infer<typeof turnSchema>;

export const practiceGuideSchema = z
  .object({
    help: z
      .object({
        nudgeAfterMs: z.int().meta({ description: "Idle time before what's live moves once" }),
        showAfterMs: z
          .int()
          .meta({ description: "Idle time before the app offers to do the turn" }),
      })
      .meta({ id: "GuideHelp" }),
    turns: z.array(turnSchema).min(1),
  })
  .meta({
    description:
      "A practice as the turns it's played in: computed from its content on every read, so a better guide reaches every lesson",
    id: "PracticeGuide",
  });

export type PracticeGuide = z.infer<typeof practiceGuideSchema>;
