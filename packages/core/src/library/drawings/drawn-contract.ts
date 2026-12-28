import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { heardRhythmSchema } from "../activities/templates/music";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
} from "../steps/contract/content-schemas";
import { drawingAreaSchema } from "./drawing-contract";

const placeSchema = z.int().min(0).meta({ description: "An index into the drawing's `places`" });

const iconSchema = labelSchema.meta({
  description: "A name in the drawing's `icons`, or in the lesson's when it has no drawing",
});

const drawnOn = {
  drawing: uuidSchema().meta({ description: "The id of the lesson's `drawing` it's drawn from" }),
};

const marksSchema = z
  .array(z.string())
  .meta({
    description:
      "The ids of the drawing's words that this screen's text sets in bold, to highlight on the drawing as in the text",
  });

const picturesSchema = z
  .object({
    kind: z.literal("pictures"),
    pictures: z.array(z.object({ icon: iconSchema, label: labelSchema }).strict()).min(1),
  })
  .strict();

const usesSchema = z
  .object({
    kind: z.literal("uses"),
    rows: z
      .array(z.object({ does: optionTextSchema, icon: iconSchema, name: labelSchema }).strict())
      .min(1),
    text: explanationSchema,
  })
  .strict();

const stillSchema = z
  .object({
    ...drawnOn,
    kind: z.literal("still"),
    look: drawingAreaSchema
      .optional()
      .meta({
        description:
          "What this screen is about: the rest of the drawing is faded. All of it when absent",
      }),
    marks: marksSchema,
    place: placeSchema,
    text: explanationSchema,
  })
  .strict();

const watchSchema = z
  .object({
    ...drawnOn,
    after: explanationSchema.meta({ description: "What came out and why, once it has stopped" }),
    afterMarks: marksSchema,
    kind: z.literal("watch"),
    marks: marksSchema,
    place: placeSchema.meta({ description: "Where the press goes first, then its film runs" }),
    press: labelSchema.meta({ description: "The button that makes it happen" }),
    start: placeSchema.meta({ description: "What's drawn before the press" }),
    text: explanationSchema.meta({
      description: "What's there, what's about to happen and where to look",
    }),
    word: labelSchema.meta({ description: "What came out, in a few words" }),
  })
  .strict();

const toolSchema = z
  .object({
    after: explanationSchema.meta({ description: "What came out and why, once it has stopped" }),
    kind: z.literal("tool"),
    rhythm: heardRhythmSchema
      .optional()
      .meta({
        description:
          "The rhythm to hear, each `x` lit as it sounds, over a steady click. In place of `explore`, which apps from before this screen would fail on",
      }),
    text: explanationSchema.meta({
      description: "What's there, what's about to happen and where to look",
    }),
    word: labelSchema.meta({ description: "What came out, in a few words" }),
  })
  .strict()
  .meta({
    description:
      "The tool in the explanation's `explore`, or a `rhythm`, does its thing by itself, once, for the learner to watch or hear",
  });

const answerSchema = z.object({ line: explanationSchema, word: labelSchema }).strict();

const placesSchema = z
  .array(placeSchema)
  .min(1)
  .meta({ description: "The drawing's places this answer is for" });

const trySchema = z
  .object({
    ...drawnOn,
    ask: promptSchema.meta({ description: "What to do and what to get" }),
    kind: z.literal("try"),
    misses: z.array(answerSchema.extend({ places: placesSchema }).strict()),
    moves: z
      .array(z.string())
      .optional()
      .meta({ description: "The only moves allowed here, by id. All of them when absent" }),
    other: answerSchema.optional().meta({ description: "For a place no other answer is for" }),
    press: labelSchema.meta({ description: "The button that tries it" }),
    start: placeSchema,
    surprise: z
      .literal(true)
      .optional()
      .meta({
        description:
          "What comes out is the lesson's surprise, nobody's hit or miss. The move is already made and there's only the button",
      }),
    text: explanationSchema.optional(),
    works: answerSchema.extend({ places: placesSchema }).strict(),
  })
  .strict();

const askSchema = z
  .object({ ask: promptSchema, icon: iconSchema, itemId: idSchema })
  .strict()
  .meta({ description: "How one of the board's items is asked about" });

const endingsSchema = z
  .object({
    ...drawnOn,
    asks: z.array(askSchema).min(1),
    endings: z
      .array(
        z
          .object({ groupId: idSchema, part: drawingAreaSchema.optional(), place: placeSchema })
          .strict(),
      )
      .min(1)
      .meta({
        description:
          "What each of the board's groups looks like: `part` of the drawing at `place`, once its film has run. None has a `part` when the pictures wouldn't tell them apart",
      }),
    kind: z.literal("endings"),
  })
  .strict();

/** The lesson's cases side by side on its map: what each looks like, and what it's called. */
export const drawnCasesSchema = z
  .array(
    z
      .object({
        line: explanationSchema.optional().meta({ description: "What was done to get it" }),
        part: drawingAreaSchema,
        place: placeSchema,
        realName: labelSchema
          .optional()
          .meta({ description: "What it's called, when it has a name" }),
        word: labelSchema.meta({ description: "What came out, in everyday words" }),
      })
      .strict(),
  )
  .min(1)
  .meta({
    description:
      "The lesson's cases, on the idea that's about them: `part` of the drawing at `place`, once its film has run",
  });

/**
 * How a screen of a drawn lesson is shown and played. The words of the content it's in say the same
 * (`wordsOfDrawn`), for whatever reads text alone.
 */
export const drawnOpeningSchema = picturesSchema.meta({ id: "DrawnOpening" });

export const drawnExplanationSchema = z
  .discriminatedUnion("kind", [stillSchema, toolSchema, trySchema, usesSchema, watchSchema])
  .meta({ id: "DrawnExplanation" });

/** On a `categorize` board, whose groups are the lesson's own endings. */
export const drawnBoardSchema = endingsSchema.meta({ id: "DrawnBoard" });

/** The screens that show pictures by name and nothing of a drawing. */
export const screenPicturesSchema = z.discriminatedUnion("kind", [picturesSchema, usesSchema]);

export type DrawnOpening = z.infer<typeof drawnOpeningSchema>;
export type DrawnExplanation = z.infer<typeof drawnExplanationSchema>;
export type DrawnBoard = z.infer<typeof drawnBoardSchema>;

export type DrawnExplanationOf<TKind extends DrawnExplanation["kind"]> = Extract<
  DrawnExplanation,
  { kind: TKind }
>;
