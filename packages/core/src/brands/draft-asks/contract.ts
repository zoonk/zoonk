import { type DraftAskKind, type DraftAskProblem, type DraftAskState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PictureArea } from "../../library/steps/contract/product-screen-schemas";
import { LEFT_OUT_REASONS } from "../material/material-contract";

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

const place = {
  language,
  problemId: uuidSchema().nullable(),
  productId: uuidSchema().nullable(),
  title: z.string().max(MAX_TITLE),
};

/** What one lesson or course is written from. Past this, nobody reads what was suggested. */
export const MATERIAL_LIMITS = { documents: 20, links: 10, pictures: 24 } as const;

const pictureIds = z.array(uuidSchema()).max(MATERIAL_LIMITS.pictures);
const documentIds = z.array(uuidSchema()).max(MATERIAL_LIMITS.documents);
const address = z.string().min(1).max(MAX_ADDRESS);

export const draftAskInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...place,
    frames: z.string().min(1).max(MAX_PATHNAME),
    kind: z.literal("recording"),
  }),
  z.strictObject({
    ...place,
    documentIds,
    kind: z.literal("material"),
    links: z.array(address).max(MATERIAL_LIMITS.links),
    pictureIds,
  }),
  z.strictObject({
    ...place,
    documentIds: documentIds.min(1),
    kind: z.literal("course"),
    pictureIds,
    /** The folder of a site its lessons are in, when it holds more than one course. */
    section: address.nullable(),
  }),
  z.strictObject({ kind: z.literal("lesson"), lessonId: uuidSchema() }),
  z.strictObject({
    /** The course this lesson is for, when that course's own words go with it. */
    courseId: uuidSchema().optional(),
    kind: z.literal("language"),
    language,
    lessonId: uuidSchema(),
  }),
]);

export type DraftAskInput = z.infer<typeof draftAskInputSchema>;

const lessonNoteSchema = z.object({
  /** The file it is, when it's in a named one. */
  name: z.string(),
  reason: z.enum(LEFT_OUT_REASONS),
  /** Its first line. */
  text: z.string(),
});

/** Something of the material that's on no screen, and why. */
export type LessonNote = z.infer<typeof lessonNoteSchema>;

export const draftReportSchema = z.object({
  /** Lines the lesson quotes that its source no longer has. */
  gone: z.array(z.string()).default([]),
  leftOut: z.array(lessonNoteSchema).default([]),
  /** Pages a suggested course leaves out. */
  pages: z.array(z.object({ id: z.string(), title: z.string(), why: z.string() })).default([]),
  /** The pages of a course each picture its team sent goes with. */
  pictures: z.array(z.object({ id: z.string(), pageId: z.string() })).default([]),
  /** What's wrong, in the material's own words: what's made up, what's missing or what's needed. */
  said: z.string().default(""),
});

export type DraftReport = z.infer<typeof draftReportSchema>;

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
  /** The draft's too, once it's `ready`. */
  id: string;
  kind: DraftAskKind;
  problem: DraftAskProblem | null;
  report: DraftReport | null;
  /** How long the recording was, to tell it from another one. */
  seconds: number | null;
  state: DraftAskState;
  title: string;
};

const MOST_CUTS = 10;

export const finishRecordedDraftSchema = z.strictObject({
  id: uuidSchema(),
  /** The attachment of each cut, in their order. Null for one this device couldn't take. */
  pictures: z.array(uuidSchema().nullable()).min(1).max(MOST_CUTS),
});
