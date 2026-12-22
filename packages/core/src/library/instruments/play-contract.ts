import { z } from "zod";
import { CHORD_QUALITIES } from "../activities/templates/_utils/music";

const INSTRUMENT_IDS = [
  "accordion",
  "altoSax",
  "bassGuitar",
  "bassoon",
  "cello",
  "clarinet",
  "doubleBass",
  "flute",
  "frenchHorn",
  "guitar",
  "mandolin",
  "oboe",
  "piano",
  "piccolo",
  "sopranoSax",
  "tenorSax",
  "trombone",
  "trumpet",
  "tuba",
  "ukulele",
  "viola",
  "violin",
  "voice",
] as const;

export const instrumentIdSchema = z.enum(INSTRUMENT_IDS).meta({ id: "InstrumentId" });

export type InstrumentId = z.infer<typeof instrumentIdSchema>;

const MIN_PLAY_TEMPO = 40;
const MAX_PLAY_TEMPO = 160;
const MAX_PLAY_PARTS = 5;
const MAX_PLAY_TIMES = 4;
const MAX_PLAY_STEPS = 64;
const HALF_BEAT = 0.5;
const MAX_STEP_BEATS = 4;
const MAX_BEATS_PER_BAR = 4;

export const playedNoteSchema = z.string().regex(/^[A-G](?:#|b)?[0-8]$/u);

export const beatsSchema = z.number().min(HALF_BEAT).max(MAX_STEP_BEATS).multipleOf(HALF_BEAT);

const partKeySchema = z
  .string()
  .regex(/^[a-z\d]+(?:-[a-z\d]+)*\/[a-z\d]+(?:-[a-z\d]+)*$/u)
  .meta({
    description:
      "`<skill>/<part>`, such as `em-d/change`. The same part has the same key in every lesson, practice and Review",
  });

export const chordShape = {
  quality: z.enum(CHORD_QUALITIES),
  root: z
    .string()
    .regex(/^[A-G](?:#|b)?$/u)
    .meta({ description: "The chord's root as written, without an octave" }),
};

const playSoundSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("note"),
    note: playedNoteSchema.meta({ description: "The note as this instrument's music writes it" }),
  }),
  z.strictObject({ kind: z.literal("chord"), ...chordShape }),
  z.strictObject({ kind: z.literal("rest") }),
]);

const tonalitySchema = z
  .string()
  .regex(/^[A-G](?:#|b)?m?$/u)
  .meta({ description: "The written key: `G`, `Bb`, or `Em` for a minor one" });

export const partShape = {
  beatsPerBar: z.int().min(2).max(MAX_BEATS_PER_BAR),
  key: partKeySchema,
  pace: z
    .enum(["free", "beat"])
    .meta({ description: "`free`: each step waits to be played. `beat`: the steps keep time" }),
  pickup: z
    .number()
    .min(HALF_BEAT)
    .multipleOf(HALF_BEAT)
    .optional()
    .meta({ description: "Beats before the first full bar, when the part starts on one" }),
  tempo: z
    .int()
    .min(MIN_PLAY_TEMPO)
    .max(MAX_PLAY_TEMPO)
    .meta({ description: "Beats per minute. Play along keeps it at either pace" }),
  times: z.int().min(1).max(MAX_PLAY_TIMES).meta({ description: "How many times it is played" }),
  title: z.string().min(1).optional().meta({ description: "A tune's name. Absent for the rest" }),
};

export const playFieldsSchema = z.strictObject({
  instrument: instrumentIdSchema,
  parts: z
    .array(
      z.strictObject({
        ...partShape,
        steps: z
          .array(z.strictObject({ beats: beatsSchema, sound: playSoundSchema }))
          .min(1)
          .max(MAX_PLAY_STEPS),
        tonality: tonalitySchema,
        view: z.enum(["blocks", "notation"]),
      }),
    )
    .min(1)
    .max(MAX_PLAY_PARTS),
});

export type PlayFields = z.infer<typeof playFieldsSchema>;
export type PlayPart = PlayFields["parts"][number];

/** One skill per key, whatever set the part comes back in. */
export function partSkillKey(partKey: string): string {
  return partKey.slice(0, partKey.indexOf("/"));
}

export const playMarkSchema = z
  .enum(["along", "heard", "helped", "missed", "rest"])
  .meta({
    description:
      "How a step went. `along`: the app played it. `helped`: only help got through it. `missed`: the beat went on without it",
    id: "PlayMark",
  });

export type PlayMark = z.infer<typeof playMarkSchema>;

const playedPartSchema = z
  .strictObject({
    key: partKeySchema,
    marks: z
      .array(playMarkSchema)
      .min(1)
      .max(MAX_PLAY_STEPS * MAX_PLAY_TIMES)
      .meta({ description: "One for each step in the order played, its repeats included" }),
    tempo: z.int().min(MIN_PLAY_TEMPO).max(MAX_PLAY_TEMPO),
  })
  .meta({ id: "PlayedPart" });

const playedSetShape = {
  listened: z
    .boolean()
    .meta({ description: "False when the whole set was Play along, with no microphone" }),
  parts: z
    .array(playedPartSchema)
    .min(1)
    .max(MAX_PLAY_PARTS)
    .meta({ description: "One for each of the set's parts, once each" }),
};

export const playedSetSchema = z.strictObject(playedSetShape).meta({ id: "PlayedSet" });

export type PlayedSet = z.infer<typeof playedSetSchema>;
