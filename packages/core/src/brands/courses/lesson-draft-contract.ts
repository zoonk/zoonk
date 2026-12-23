import { StepKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_LINE_TEXT } from "./line-limits";

const MAX_SCREENS = 100;
const MAX_IDEAS = 20;
/** One publish is one batch of changes, which holds 50. */
const MAX_QUESTIONS = 40;
const MAX_ANSWERS = 8;
const MAX_REQUEST_KEY = 60;

/** Every screen they saw is somewhere in what they send, once: kept in the list or deleted. */
function accountsForAll({
  deleted,
  list,
  seen,
}: {
  deleted: readonly { id: string }[];
  list: readonly object[];
  seen: readonly string[];
}): boolean {
  const kept = list.flatMap((entry) =>
    "id" in entry && typeof entry.id === "string" ? [entry.id] : [],
  );

  const named = [...kept, ...deleted.map(({ id: gone }) => gone)].toSorted();
  return named.join(",") === [...seen].toSorted().join(",");
}

const id = uuidSchema();
const content = z.record(z.string(), z.json());
const text = z.string().trim().min(1).max(MAX_LINE_TEXT);

/** A drawing they asked for, on the company's bill: what it shows, and the words for who can't see it. */
const drawSchema = z.strictObject({ alt: text, prompt: text });

const pictureFields = { draw: drawSchema.optional(), pictureId: id.nullable() };

/** `was` is what the person had in front of them, so nothing newer is written over. */
const keptSchema = z.strictObject({
  edit: z
    .strictObject({
      ...pictureFields,
      content,
      was: z.strictObject({ content, pictureId: id.nullable() }),
    })
    .optional(),
  id,
});

const addedSchema = z.strictObject({ ...pictureFields, content, kind: z.enum(StepKind) });

const ideaSchema = z.strictObject({ label: text, text });

export const lessonDraftSchema = z.strictObject({
  answers: z
    .array(z.strictObject({ id, kind: z.enum(["answer", "buddy"]), text, was: z.string() }))
    .max(MAX_ANSWERS)
    .default([]),
  ideas: z
    .strictObject({
      list: z
        .array(ideaSchema.extend({ from: z.int().nonnegative().optional() }))
        .min(1)
        .max(MAX_IDEAS),
      was: z.array(z.strictObject({ label: z.string(), text: z.string() })),
    })
    .optional(),
  lessonId: id,
  questions: z
    .array(
      z.union([
        z.strictObject({ content, id, was: content }),
        z.strictObject({ id, isDeleted: z.literal(true), was: content }),
        z.strictObject({ content }),
      ]),
    )
    .max(MAX_QUESTIONS)
    .default([]),
  /** The same press sent twice publishes once. */
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
  screens: z
    .strictObject({
      /** The screens they deleted, with what each said then. */
      deleted: z.array(z.strictObject({ id, was: content })).max(MAX_SCREENS),
      /** All of the lesson, in the order they want it. */
      list: z.array(z.union([keptSchema, addedSchema])).max(MAX_SCREENS),
      /** The ids of the screens they saw, in order. */
      seen: z.array(id).max(MAX_SCREENS),
    })
    .refine((screens) => accountsForAll(screens)),
});

/** What someone wrote over a lesson, sent whole when they press Publish. */
export type LessonDraft = z.input<typeof lessonDraftSchema>;
export type SentDraft = z.output<typeof lessonDraftSchema>;
