import { type JsonObject } from "@zoonk/utils/json";
import { z } from "zod";

/** `WorkAnswer.answer`: what was given, and how. */
const savedAnswerSchema = z.object({
  /** Null when nobody timed it: a card, a sheet or a teacher's tap. */
  durationMs: z.number().nullable(),
  /** Why it missed, once the student asked. */
  explanation: z.string().optional(),
  given: z.unknown(),
  /** When a model was asked about it, so it's asked once however often the request comes. */
  modelAskedAt: z.partialRecord(z.enum(["explanation", "verdict"]), z.iso.datetime()).optional(),
  /** The answer as it reads. Null for the student's own words, which are sealed apart, and once its time is over. */
  picked: z.string().nullable(),
  /** What they wrote on paper, cut out of their sheet: the name of one of the work's own files. */
  picture: z.string().optional(),
  /** Partial credit, from 0 to 1. */
  score: z.number().nullable(),
  /** The lesson's screen it was given on, when that screen asks several things and this is one of them. */
  screen: z.string().optional(),
  usedHelp: z.boolean(),
});

export type SavedAnswer = z.infer<typeof savedAnswerSchema> & { given: JsonObject | null };

export function readSavedAnswer(value: unknown) {
  return savedAnswerSchema.parse(value);
}
