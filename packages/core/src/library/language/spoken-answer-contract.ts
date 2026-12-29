import { normalizeContentType } from "@zoonk/utils/upload";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RefusedUsage } from "../../entitlements/contract";
import { answerDurationSchema, answerTimeZoneSchema } from "../../learner/contract";
import { MAX_PRACTICE_ANSWERS } from "../../mistakes/contract";
import { mistakePracticeFeedbackSchema } from "../../mistakes/practice-feedback";
import { disputeIdSchema } from "../../spoken-takes/spoken-grade-contract";

/** What every app records: Opus in WebM, or AAC in MP4. */
const SPOKEN_AUDIO_MEDIA_TYPES = ["audio/webm", "audio/mp4", "audio/m4a", "audio/x-m4a"] as const;

const MAX_NOTEBOOK_ANSWER_IDS_LENGTH = 4096;
const MAX_MIC_STARTUP_MS = 60_000;

export { MAX_SPOKEN_AUDIO_BYTES } from "./take-size";

export const MAX_SPOKEN_ANSWER_DURATION_MS = 60_000;

export const micStartupMsSchema = z
  .preprocess(
    (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
    z.int().min(0).max(MAX_MIC_STARTUP_MS),
  )
  .optional()
  .meta({
    description:
      "Milliseconds between pressing Record and the recorder starting, measured on a monotonic clock. On iOS and Android, any time awaiting microphone permission is excluded.",
  });

export function isSpokenAudioMediaType(mediaType: string): boolean {
  const base = normalizeContentType(mediaType);
  return SPOKEN_AUDIO_MEDIA_TYPES.some((type) => type === base);
}

export const spokenAnswerFieldsSchema = z
  .object({
    answerIds: z
      .string()
      .max(MAX_NOTEBOOK_ANSWER_IDS_LENGTH)
      .transform((value, ctx) => {
        try {
          return JSON.parse(value) as unknown;
          // oxlint-disable-next-line zoonk/no-silent-catch -- Text that isn't JSON is the client's invalid input, answered as a validation issue.
        } catch {
          ctx.issues.push({
            code: "custom",
            input: value,
            message: "Send answerIds as a JSON array",
          });

          return z.NEVER;
        }
      })
      .pipe(z.array(uuidSchema()).max(MAX_PRACTICE_ANSWERS - 1))
      .optional()
      .meta({ description: "For notebook practice, a JSON array of the run's earlier answer IDs" }),
    attemptId: uuidSchema()
      .optional()
      .meta({
        description:
          "ID for this recording. A retry after grading returns the saved result without using more help. While grading is in progress, a retry can return 429. Required for notebook practice and a block's screen.",
      }),
    blockId: uuidSchema()
      .optional()
      .meta({
        description:
          "The day block for notebook practice. Without `mistakeId`, the practice or review block one of whose questions this screen takes the place of (`screen`), sent with `studySessionId`",
      }),
    durationMs: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_SPOKEN_ANSWER_DURATION_MS)
      .meta({ description: "How long the learner spoke, in milliseconds" }),
    goalId: uuidSchema().optional(),
    micStartupMs: micStartupMsSchema,
    mistakeId: uuidSchema().optional(),
    mockId: uuidSchema().optional().meta({ description: "The finished mock for mistake practice" }),
    practiceDurationMs: z.coerce.number().int().pipe(answerDurationSchema).optional(),
    roundId: uuidSchema().optional(),
    runId: uuidSchema()
      .optional()
      .meta({
        description:
          "The lesson run it was said in. Required for a screen of another lesson that opens this one (`openers`), which is then recorded outside both lessons",
      }),
    skillId: uuidSchema().optional(),
    studySessionId: uuidSchema().optional().meta({ description: "Today's study session, if any" }),
    timeZone: answerTimeZoneSchema,
    usedHelp: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional()
      .meta({
        description:
          "Whether the learner uncovered the line of a screen that asks for it from memory (`fromMemory`) before saying it. Sent with every such recording, `false` included: without it, the line was in view and nothing was recalled",
      }),
  })
  .strict()
  .refine((fields) => !(fields.mistakeId || fields.blockId) || Boolean(fields.attemptId), {
    error: "Recordings of the notebook and of a block require an attemptId",
    path: ["attemptId"],
  });

export type SpokenAnswerFields = z.infer<typeof spokenAnswerFieldsSchema>;

const spokenWordResultSchema = z
  .object({
    heard: z
      .string()
      .nullable()
      .meta({ description: "What we heard in this word's place; null when right or not heard" }),
    status: z.enum(["correct", "different", "missed"]),
    text: z.string().meta({ description: "The word as written in the expected sentence" }),
  })
  .meta({ id: "SpokenWordResult" });

const takeClipSchema = z
  .object({
    endMs: z.int().positive().max(MAX_SPOKEN_ANSWER_DURATION_MS),
    startMs: z.int().min(0).max(MAX_SPOKEN_ANSWER_DURATION_MS),
  })
  .meta({
    description:
      "The half-open interval in milliseconds in the audio submitted with this request. Only present for a reliably located substitution on a newly graded take.",
    id: "SpokenTakeClip",
  });

export type SpokenTakeClip = z.infer<typeof takeClipSchema>;

const spokenPracticeWordSchema = spokenWordResultSchema
  .extend({
    audioUrl: z
      .string()
      .nullable()
      .meta({
        description:
          "The word said by a native voice; null when it has none, so apps read it aloud with a speech clip (`POST /speech-clips`)",
      }),
    respelling: z
      .string()
      .nullable()
      .meta({
        description:
          'How it sounds, spelled for the learner\'s language ("rént"). Null when that would only repeat the word',
      }),
    romanization: z
      .string()
      .nullable()
      .optional()
      .meta({
        description:
          "How it's read in Latin letters, as in the sentence's `romanization`. Null for a sentence without one",
      }),
    takeClip: takeClipSchema.optional(),
    tip: z
      .string()
      .nullable()
      .meta({ description: "One sound tip in the learner's language, when the word has a trap" }),
  })
  .meta({ id: "SpokenPracticeWord" });

export const spokenAnswerGradeSchema = z
  .object({
    attemptId: uuidSchema(),
    checked: z
      .boolean()
      .optional()
      .meta({
        description:
          "False when the sentence was corrected after the learner started the lesson: the take wasn't scored or saved and counts neither way. Absent when it was scored",
      }),
    disputeId: disputeIdSchema,
    explanation: z
      .string()
      .nullable()
      .meta({
        description:
          "What we heard and how to say the words that came out as others. Null when the rest weren't said at all",
      }),
    isCorrect: z
      .boolean()
      .meta({
        description:
          "Every word was heard as expected, or a line said from memory was another right way to say it",
      }),
    practice: mistakePracticeFeedbackSchema.optional(),
    score: z.number().min(0).max(1).meta({ description: "Share of words heard as expected" }),
    transcript: z.string(),
    transcriptRomanization: z
      .string()
      .nullable()
      .optional()
      .meta({
        description:
          "How the transcript of a wrong take sounds, in Latin letters. Null for a line without a romanization, and when it couldn't be written",
      }),
    words: z.array(spokenWordResultSchema),
    wordsToPractice: z
      .array(spokenPracticeWordSchema)
      .meta({
        description:
          "At most two words that came out wrong, worth hearing again, as written in the sentence without the marks around them. Empty when the learner said other words instead",
      }),
  })
  .meta({ id: "SpokenAnswerGrade" });

export const recordingGradeSchema = spokenAnswerGradeSchema.omit({
  attemptId: true,
  disputeId: true,
  practice: true,
});

export type SpokenAnswerGrade = z.infer<typeof spokenAnswerGradeSchema>;

export type GradeSpokenAnswerResult =
  | { grade: SpokenAnswerGrade; status: "graded" }
  | { status: "invalidAudio" }
  | { status: "missedStart" }
  | { status: "noSpeech" }
  | RefusedUsage
  | { status: "notFound" }
  | { status: "unauthorized" };
