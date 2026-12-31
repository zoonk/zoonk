import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_LINE = 600;
const MAX_ON_PICTURE = 80;
const MAX_WHERE = 60;
const MAX_EDITS = 200;

const lineSchema = z.string().trim().min(1).max(MAX_LINE);
const whereSchema = z.string().min(1).max(MAX_WHERE);

const few = <Edits extends Record<string, string>>(edits: Edits) =>
  Object.keys(edits).length <= MAX_EDITS;

/** What somebody changed on a lesson that's on a drawing: words, and the cases and tries that go. */
export const drawnEditsSchema = z.strictObject({
  dropped: z.array(whereSchema).max(MAX_EDITS).default([]),
  lessonId: uuidSchema(),
  /** What the picture says instead, by what it says now. */
  onPicture: z
    .record(z.string().min(1).max(MAX_LINE), z.string().trim().min(1).max(MAX_ON_PICTURE))
    .refine(few)
    .default({}),
  /** What this press is, so sending it again finds the change it made. */
  requestKey: uuidSchema(),
  /** What each line says instead, by where it is (`listDrawnLines`). */
  said: z.record(whereSchema, lineSchema).refine(few).default({}),
  /** The version of the lesson they were looking at. */
  version: z.int().positive(),
});

export type DrawnEditsInput = z.input<typeof drawnEditsSchema>;

const batchId = z.string();

/** What came of it: what any publish answers, and what only a drawing can (`PublishAnswer`). */
export const drawnAnswerSchema = z.discriminatedUnion("status", [
  z.object({
    batchId,
    kept: z.array(z.string()).optional(),
    status: z.enum(["finishing", "limitReached", "preparing", "published"]),
  }),
  /** The company's own AI suggested it, and a person decides. */
  z.object({ batchId, status: z.literal("waiting") }),
  z.object({
    status: z.enum([
      "changed",
      "forbidden",
      "invalid",
      "notFound",
      "subscriptionNeeded",
      "unauthorized",
    ]),
  }),
  /** The picture is still drawn for these numbers. */
  z.object({
    left: z.array(z.object({ at: z.string(), number: z.string() })),
    status: z.literal("numberLeft"),
  }),
  /** These words, as they were typed, don't fit where they stand on the picture. */
  z.object({ status: z.literal("tooLong"), words: z.array(z.string()) }),
]);

export type DrawnAnswer = z.output<typeof drawnAnswerSchema>;
