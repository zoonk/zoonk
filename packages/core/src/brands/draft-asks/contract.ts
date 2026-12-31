import { type DraftAskKind, type DraftAskProblem, type DraftAskState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PictureArea } from "../../library/steps/contract/product-screen-schemas";

const MAX_ADDRESS = 2000;
const MAX_LANGUAGE = 10;
const MAX_PATHNAME = 500;
const MAX_TITLE = 200;

export const RECORDING_LIMITS = {
  /** Three times what the pictures of the longest recording take. */
  bytes: 15_728_640,
  /** What our AI looks at of one, however long it is, so its price has an end. */
  frames: 90,
  seconds: 180,
} as const;

/** How large a picture of a moment is: enough to read a button on a phone's screen or a computer's. */
export const FRAME_EDGES = { long: 1100, short: 480 } as const;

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
    /** Where its pictures were sent. */
    frames: z.string().min(1).max(MAX_PATHNAME),
    kind: z.literal("recording"),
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
export type PictureCut = {
  clip: { end: number; start: number } | null;
  /** All that's kept of a clip's picture. A still is kept whole, and shown in part. */
  part: PictureArea | null;
  still: number;
};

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
