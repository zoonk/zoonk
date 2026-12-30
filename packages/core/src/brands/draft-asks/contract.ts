import { type DraftAskKind, type DraftAskProblem, type DraftAskState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_ADDRESS = 2000;
const MAX_LANGUAGE = 10;
const MAX_PATHNAME = 500;
const MAX_TITLE = 200;

export const RECORDING_LIMITS = {
  /** What's sent is a small copy, so this is far past three minutes of one. */
  bytes: 20_971_520,
  seconds: 180,
} as const;

export const RECORDING_FILES = { "video/mp4": "mp4", "video/webm": "webm" } as const;

const recordingContentTypeSchema = z.enum(["video/mp4", "video/webm"]);

export const recordingUploadSchema = z.strictObject({ contentType: recordingContentTypeSchema });

const language = z.string().min(2).max(MAX_LANGUAGE);

/** What someone already said the lesson is about, before they pressed. */
const place = {
  language,
  problemId: uuidSchema().nullable(),
  productId: uuidSchema().nullable(),
  title: z.string().max(MAX_TITLE),
};

export const draftAskInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...place,
    kind: z.literal("recording"),
    /** Where the small copy was sent. */
    recording: z.string().min(1).max(MAX_PATHNAME),
  }),
  z.strictObject({ ...place, kind: z.literal("page"), url: z.string().min(1).max(MAX_ADDRESS) }),
  z.strictObject({ kind: z.literal("language"), language, lessonId: uuidSchema() }),
]);

export type DraftAskInput = z.infer<typeof draftAskInputSchema>;

export const draftAskSchema = z.strictObject({
  /** Made on their device, so pressing twice asks once. */
  id: uuidSchema(),
  input: draftAskInputSchema,
});

/** Seconds from the recording's start. */
export type PictureCut = { clip: { end: number; start: number } | null; still: number };

export type DraftAsk = {
  createdAt: Date;
  /** What this device takes from the recording, screen by screen, while the ask is `cutting`. */
  cuts: PictureCut[] | null;
  /** The draft to open, once it's `ready`. */
  draftId: string | null;
  id: string;
  kind: DraftAskKind;
  problem: DraftAskProblem | null;
  /** How long the recording was, to tell it from another one. */
  seconds: number | null;
  state: DraftAskState;
  /** What the lesson will be called: the person's own name for it, or ours. */
  title: string;
};

const MOST_CUTS = 10;

export const finishRecordedDraftSchema = z.strictObject({
  id: uuidSchema(),
  /** The attachment of each cut, in their order. Null for one this device couldn't take. */
  pictures: z.array(uuidSchema().nullable()).min(1).max(MOST_CUTS),
});
