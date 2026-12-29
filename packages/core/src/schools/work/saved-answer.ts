import { type JsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type GradedAnswer, INFERRED_KNOWN_ANSWER } from "../../learner/answer-rating";

/** `WorkAnswer.answer`: what was given and what a review needs to weigh it again later. */
const savedAnswerSchema = z.object({
  /** Null when nobody timed it: a card, a sheet or a teacher's tap. */
  durationMs: z.number().nullable(),
  expectedDurationMs: z.number().optional(),
  /** Why it missed, once the student asked. */
  explanation: z.string().optional(),
  given: z.unknown(),
  /** When a model was asked about it, so it's asked once however often the request comes. */
  modelAskedAt: z.partialRecord(z.enum(["explanation", "verdict"]), z.iso.datetime()).optional(),
  /** The answer as it reads. Null for the student's own words, which are sealed apart. */
  picked: z.string().nullable(),
  /** What they wrote on paper, cut out of their sheet: the name of one of the work's own files. */
  picture: z.string().optional(),
  /** Partial credit, from 0 to 1. */
  score: z.number().nullable(),
  /** The lesson's screen it was given on, when that screen asks several things and this is one of them. */
  screen: z.string().optional(),
  /** A test's answers measure. They don't teach. */
  teaches: z.boolean(),
  usedHelp: z.boolean(),
});

export type SavedAnswer = z.infer<typeof savedAnswerSchema> & { given: JsonObject | null };

/** One whose time was over. Whether it was right stays beside it, and nothing says how it was answered. */
const ERASED: z.infer<typeof savedAnswerSchema> = {
  durationMs: null,
  given: null,
  picked: null,
  score: null,
  teaches: true,
  usedHelp: false,
};

export function readSavedAnswer(value: unknown) {
  return value === null ? ERASED : savedAnswerSchema.parse(value);
}

export function toGradedAnswer({
  isCorrect,
  saved,
}: {
  isCorrect: boolean;
  saved: ReturnType<typeof readSavedAnswer>;
}): GradedAnswer {
  return {
    durationMs: saved.durationMs ?? INFERRED_KNOWN_ANSWER.durationMs,
    expectedDurationMs: saved.durationMs === null ? undefined : saved.expectedDurationMs,
    isCorrect,
    score: saved.score,
    usedHint: saved.usedHelp,
  };
}
