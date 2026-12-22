import { z } from "zod";
import {
  beatsSchema,
  chordShape,
  instrumentIdSchema,
  partShape,
  playedNoteSchema,
  playedSetSchema,
} from "./play-contract";
import { midiSchema, playDrawingSchema, playPositionSchema } from "./play-position-contract";

const HIGHEST_PITCH_CLASS = 11;
const LAST_PROGRAM = 127;

const scoreStepSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        beats: beatsSchema,
        kind: z.literal("note"),
        midi: midiSchema.meta({ description: "What it sounds: what to play and to listen for" }),
        position: playPositionSchema,
        written: playedNoteSchema.meta({
          description: "As the instrument's music writes it, which can differ from what it sounds",
        }),
      })
      .meta({ id: "PlayScoreNote" }),
    z
      .object({
        beats: beatsSchema,
        kind: z.literal("chord"),
        midis: z.array(midiSchema).min(2).meta({ description: "Every note that sounds, in order" }),
        pitchClasses: z
          .array(z.int().min(0).max(HIGHEST_PITCH_CLASS))
          .meta({ description: "What to listen for: the chord's notes from 0 (C) to 11 (B)" }),
        position: playPositionSchema,
        ...chordShape,
        written: z
          .array(playedNoteSchema)
          .meta({ description: "The name of each of `midis`, spelled as the chord spells it" }),
      })
      .meta({ id: "PlayScoreChord" }),
    z.object({ beats: beatsSchema, kind: z.literal("rest") }).meta({ id: "PlayScoreRest" }),
  ])
  .meta({ id: "PlayScoreStep" });

const limitsSchema = z
  .object({
    anyOctave: z
      .boolean()
      .meta({ description: "A single note counts in any octave: the listener's `octave` match" }),
    cents: z.number().meta({ description: "How far off a note still counts" }),
    earlyMs: z
      .int()
      .meta({
        description:
          "On the beat, how long before a step's own time its sound already counts for it",
      }),
    help: z
      .object({
        hintAfterTries: z
          .int()
          .meta({ description: "Tries that sounded but didn't match before the position pulses" }),
        passAfterTries: z
          .int()
          .meta({
            description: "Such tries before the step passes, left open and counted in `helped`",
          }),
        pauseAfterMs: z.int().meta({ description: "Silence before the set pauses" }),
        playAfterMs: z
          .int()
          .meta({ description: "Silence before the app plays the target once and waits again" }),
        switchAfterPassed: z
          .int()
          .meta({ description: "Steps passed in a row before the set switches to Play along" }),
      })
      .meta({ id: "PlayHelpLimits" }),
    holdMs: z.int().meta({ description: "How long a note is held to count" }),
    inTuneCents: z.number().meta({ description: "How close an open string is to be in tune" }),
  })
  .meta({ id: "PlayLimits" });

export type PlayLimits = z.infer<typeof limitsSchema>;

export const playScoreSchema = z
  .object({
    instrument: z
      .object({
        drawing: playDrawingSchema,
        id: instrumentIdSchema,
        program: z
          .int()
          .min(0)
          .max(LAST_PROGRAM)
          .meta({ description: "Its General MIDI sound, counted from 0" }),
      })
      .meta({ id: "PlayInstrument" }),
    limits: limitsSchema,
    parts: z.array(
      z
        .object({
          ...partShape,
          abc: z
            .string()
            .nullable()
            .meta({
              description:
                "The part in ABC notation, in written pitch, one note or rest per step in order. Null for `blocks`",
            }),
          steps: z.array(scoreStepSchema),
          tonicMidi: midiSchema.meta({
            description:
              "The key's first note, the same for every part of the set in that key. A singer's own hummed note takes its place, and every `midi` moves by the difference",
          }),
          view: z
            .enum(["blocks", "staff", "tab"])
            .meta({ description: "How the coming steps are shown" }),
        })
        .meta({ id: "PlayScorePart" }),
    ),
  })
  .meta({
    description:
      "All a client needs to draw, sound and judge a `play` set: computed from its fields and the instrument on every read, so a corrected position or limit reaches every lesson",
    id: "PlayScore",
  });

export type PlayScore = z.infer<typeof playScoreSchema>;
export type PlayScorePart = PlayScore["parts"][number];
export type PlayScoreStep = z.infer<typeof scoreStepSchema>;

export const playSetViewSchema = z
  .object({
    played: playedSetSchema
      .nullable()
      .meta({ description: "What was heard, once the block is finished" }),
    score: playScoreSchema,
  })
  .meta({
    description:
      "The set an instrument course's practice, Review or stage end plays in place of questions. Finish the block with what was heard (`played`)",
    id: "PlaySetView",
  });

export type PlaySetView = z.infer<typeof playSetViewSchema>;
