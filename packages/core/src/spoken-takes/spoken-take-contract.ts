import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** A disputed take and its recording are deleted this many days after the dispute. */
export const SPOKEN_TAKE_RETENTION_DAYS = 90;

/** A learner keeps at most this many sent recordings at once. */
export const MAX_STORED_SPOKEN_TAKES = 20;

export const disputeIdSchema = uuidSchema()
  .nullable()
  .meta({
    description:
      "Set when the take was heard as wrong and hasn't counted yet: `POST /spoken-takes/{disputeId}/dispute` takes it back when the learner said it right. Null for a right take, or one that already counted or wasn't scored",
  });

/** Marks a restored lesson answer that was a disputed spoken take. */
export const disputedAnswerSchema = z
  .boolean()
  .optional()
  .meta({
    description:
      "Set on a spoken take the learner said they said right (`POST /spoken-takes/{takeId}/dispute`): the screen is answered, but the take counts neither way, so it's no miss, mistake or break in a streak. `checked` and `isCorrect` are false. Always true when present; absent on every other answer",
  });

export const spokenTakeDisputeSchema = z
  .object({
    recording: z
      .enum(["wanted", "notWanted"])
      .meta({
        description:
          "`wanted` when the disputed take's recording can be sent with `POST /spoken-takes/{takeId}/recording` for our team to listen to and improve how speech is checked. `notWanted` when the take counted, the learner already has 20 recordings kept, or recordings can't be kept right now",
      }),
    status: z
      .enum(["disputed", "counted"])
      .meta({
        description:
          "`disputed`: the take doesn't count; no answer, mistake, word to practice or lower score comes from it. `counted`: the take had already counted when the dispute arrived and stays as graded",
      }),
  })
  .meta({ id: "SpokenTakeDispute" });

export type SpokenTakeDispute = z.infer<typeof spokenTakeDisputeSchema>;

export type DisputeSpokenTakeResult = SpokenTakeDispute | { status: "notFound" | "unauthorized" };

export const spokenTakeRecordingSchema = z
  .object({
    status: z
      .enum(["stored", "notWanted"])
      .meta({
        description: `\`stored\`: the recording is kept for our team, until ${SPOKEN_TAKE_RETENTION_DAYS} days after the dispute or until the account is deleted. \`notWanted\`: it wasn't kept, because the learner already has ${MAX_STORED_SPOKEN_TAKES} recordings kept or recordings can't be kept right now`,
      }),
  })
  .meta({ id: "SpokenTakeRecording" });

type SpokenTakeRecording = z.infer<typeof spokenTakeRecordingSchema>;

export type ShareDisputedTakeResult =
  | SpokenTakeRecording
  | { status: "invalidAudio" | "notFound" | "unauthorized" };

/** A staff listener's judgment of a disputed take; the learner's claim is never the label. */
export const SPOKEN_TAKE_LABELS = ["understandable", "notUnderstandable", "unusable"] as const;

const spokenTakeLabelSchema = z.enum(SPOKEN_TAKE_LABELS);

type SpokenTakeLabel = z.infer<typeof spokenTakeLabelSchema>;

const MAX_LABELED_WORDS = 50;
const MAX_LABELED_WORD_LENGTH = 100;

const labeledWordsSchema = z
  .array(z.string().trim().min(1).max(MAX_LABELED_WORD_LENGTH))
  .max(MAX_LABELED_WORDS);

/**
 * `flaggedWords` are words a native listener wouldn't understand; `unscoredWords` are small words
 * that slipped but a listener still follows in context. Both are words of the take's sentence.
 * Understandable means nothing is flagged, not understandable flags at least one word, and an
 * unusable recording (noise, another sentence, nobody speaking) carries no words.
 */
export const disputedTakeLabelInputSchema = z
  .object({
    flaggedWords: labeledWordsSchema,
    label: spokenTakeLabelSchema,
    takeId: uuidSchema(),
    unscoredWords: labeledWordsSchema,
  })
  .strict()
  .refine(
    ({ flaggedWords, label }) =>
      label === "notUnderstandable" ? flaggedWords.length > 0 : flaggedWords.length === 0,
    {
      message: "Flag the words a listener wouldn't understand, and only then",
      path: ["flaggedWords"],
    },
  )
  .refine(({ label, unscoredWords }) => label !== "unusable" || unscoredWords.length === 0, {
    message: "An unusable recording has no words to leave out",
    path: ["unscoredWords"],
  });

const SPOKEN_TAKE_SURFACES = ["lesson", "replay", "review"] as const;

type SpokenTakeSurface = (typeof SPOKEN_TAKE_SURFACES)[number];

export const DISPUTED_TAKES_PAGE_SIZE = 50;

const MAX_LANGUAGE_CODE_LENGTH = 16;
const MAX_PAGE = 10_000;

export const disputedTakeListInputSchema = z
  .object({
    labelState: z.enum(["labeled", "unlabeled"]).optional(),
    language: z.string().trim().min(2).max(MAX_LANGUAGE_CODE_LENGTH).optional(),
    page: z.int().min(1).max(MAX_PAGE).default(1),
  })
  .strict();

export type DisputedTakeListInput = z.input<typeof disputedTakeListInputSchema>;

type DisputedTakeLabeling = {
  flaggedWords: string[];
  label: SpokenTakeLabel;
  labeledAt: Date;
  labeledBy: { id: string; name: string } | null;
  unscoredWords: string[];
};

/** One disputed take with a kept recording, as staff list it. */
export type DisputedTakeRow = {
  disputedAt: Date;
  /** When the take and its recording are deleted. */
  expiresAt: Date;
  /** The word the take practiced, for a 'Say it again' review; null for a whole sentence. */
  focusWord: string | null;
  id: string;
  label: SpokenTakeLabel | null;
  language: string;
  sentence: string;
  surface: SpokenTakeSurface;
  userLanguage: string;
};

/**
 * One disputed take for labeling. `grader` is what the grader heard, returned with the rest: the
 * page keeps it out of sight until the listener's own label is saved, so it can't steer the label.
 */
export type DisputedTakeDetail = DisputedTakeRow & {
  grader: {
    transcript: string;
    words: { heard: string | null; status: "correct" | "different" | "missed"; text: string }[];
  };
  labeled: DisputedTakeLabeling | null;
  /** The sentence's words in order, as the grader split them: what a label may flag or leave out. */
  sentenceWords: string[];
};

export type DisputedTakeRecording = {
  contentType: string;
  status: "ready";
  stream: ReadableStream<Uint8Array>;
};

/** What the grader eval needs to grade a labeled take again, the shape of its real-voice cases. */
const labeledDisputedTakeSchema = z.object({
  flaggedWords: z.array(z.string()),
  id: uuidSchema(),
  label: z.enum(["understandable", "notUnderstandable"]),
  language: z.string(),
  learnerLanguage: z.string(),
  mediaType: z.string(),
  targetText: z.string(),
  unscoredWords: z.array(z.string()),
});

export type LabeledDisputedTake = z.infer<typeof labeledDisputedTakeSchema>;

export const labeledDisputedTakesPageSchema = z.object({
  nextCursor: uuidSchema().nullable(),
  takes: z.array(labeledDisputedTakeSchema),
});

export type LabeledDisputedTakesPage = z.infer<typeof labeledDisputedTakesPageSchema>;

export const labeledDisputedTakesInputSchema = z
  .object({ cursor: uuidSchema().optional() })
  .strict();
