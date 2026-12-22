import { z } from "zod";
import { playedNoteSchema } from "./play-contract";

const MAX_MIDI = 127;
const MAX_FINGER = 5;
const SCALE_DEGREES = 7;
export const SLIDE_POSITIONS = 7;

export const midiSchema = z.int().min(0).max(MAX_MIDI);

const handSchema = z.enum(["left", "right"]);

const fingerSchema = z
  .int()
  .min(1)
  .max(MAX_FINGER)
  .nullable()
  .meta({
    description:
      "The finger's number as the instrument's teachers count it. Null for none: an open string, or a key any finger can take",
  });

const stringPressSchema = z.object({
  finger: fingerSchema,
  fret: z.int().min(0).meta({ description: "Semitones above the open string; 0 is open" }),
  midi: midiSchema.meta({ description: "What this string sounds" }),
});

export const playPositionSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        kind: z.literal("frets"),
        strings: z
          .array(stringPressSchema.nullable())
          .meta({
            description:
              "One entry per string of the instrument, in its order. Null isn't played. The same finger on several strings of one fret is a barre",
          }),
      })
      .meta({ id: "PlayPositionFrets" }),
    z
      .object({
        ...stringPressSchema.shape,
        kind: z.literal("string"),
        string: z.int().min(0).meta({ description: "Index in the instrument's strings" }),
      })
      .meta({ id: "PlayPositionString" }),
    z
      .object({
        keys: z
          .array(z.object({ finger: fingerSchema, hand: handSchema, midi: midiSchema }))
          .min(1)
          .meta({ description: "Lowest key first" }),
        kind: z.literal("keys"),
      })
      .meta({ id: "PlayPositionKeys" }),
    z
      .object({
        kind: z.literal("valves"),
        partial: z
          .int()
          .min(1)
          .meta({
            description:
              "Which note of the harmonic series the lips pick; a higher one is a faster buzz",
          }),
        pressed: z
          .array(z.int().min(1))
          .meta({ description: "Valve numbers from 1, the first finger's. Empty is open" }),
      })
      .meta({ id: "PlayPositionValves" }),
    z
      .object({
        kind: z.literal("slide"),
        partial: z.int().min(1),
        position: z
          .int()
          .min(1)
          .max(SLIDE_POSITIONS)
          .meta({ description: "1 is closed, 7 fully out" }),
      })
      .meta({ id: "PlayPositionSlide" }),
    z
      .object({
        closed: z
          .array(z.string())
          .meta({ description: "The ids of the instrument's keys and holes held down" }),
        kind: z.literal("holes"),
      })
      .meta({ id: "PlayPositionHoles" }),
    z
      .object({
        degree: z
          .int()
          .min(1)
          .max(SCALE_DEGREES)
          .nullable()
          .meta({ description: "Step of the scale from 1; null outside the scale" }),
        kind: z.literal("height"),
        semitones: z.int().meta({ description: "Above (or below) the part's `tonicMidi`" }),
      })
      .meta({ id: "PlayPositionHeight" }),
  ])
  .meta({ description: "Where the hands go for one step", id: "PlayPosition" });

export type PlayPosition = z.infer<typeof playPositionSchema>;
export type PositionOf<TKind extends PlayPosition["kind"]> = Extract<PlayPosition, { kind: TKind }>;

const openStringSchema = z.object({
  midi: midiSchema.meta({ description: "What the open string sounds, to tune to" }),
  written: playedNoteSchema,
});

const holeSchema = z.object({
  finger: z.enum(["thumb", "index", "middle", "ring", "little"]),
  hand: handSchema,
  id: z.string(),
  shape: z
    .enum(["hole", "key", "half"])
    .meta({
      description:
        "`hole` is round, `key` a small lever. `half` is the lower half of the hole at the same place, drawn only while it's held: the finger rolls down and leaves the rest open",
    }),
  x: z.number(),
  y: z
    .number()
    .meta({ description: "From the mouthpiece down. A main hole is 1 across, in `x` and `y`" }),
});

export type InstrumentHole = z.infer<typeof holeSchema>;

const stringsSchema = z
  .array(openStringSchema)
  .min(1)
  .meta({
    description:
      "As they lie on the neck, the one players number highest first: string 6 to 1 on a guitar, G to E on a violin",
  });

export const playDrawingSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("frets"), strings: stringsSchema }).meta({ id: "PlayDrawingFrets" }),
    z
      .object({ kind: z.literal("string"), strings: stringsSchema })
      .meta({ id: "PlayDrawingString" }),
    z
      .object({ highest: midiSchema, kind: z.literal("keys"), lowest: midiSchema })
      .meta({ id: "PlayDrawingKeys" }),
    z.object({ kind: z.literal("valves"), valves: z.int() }).meta({ id: "PlayDrawingValves" }),
    z.object({ kind: z.literal("slide"), positions: z.int() }).meta({ id: "PlayDrawingSlide" }),
    z
      .object({ holes: z.array(holeSchema).min(1), kind: z.literal("holes") })
      .meta({ id: "PlayDrawingHoles" }),
    z.object({ kind: z.literal("height") }).meta({ id: "PlayDrawingHeight" }),
  ])
  .meta({
    description: "The instrument itself. Its `kind` is the kind of every step's `position`",
    id: "PlayDrawing",
  });

export type PlayDrawing = z.infer<typeof playDrawingSchema>;
