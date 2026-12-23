import { StepKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { countAllowedScreens } from "../../content-fixes/handlers/lesson-screens/limits";
import { MAX_CHANGED_QUESTIONS, MAX_IDEAS, MAX_LINE_TEXT } from "./line-limits";

const MAX_ANSWERS = 200;
const MAX_TOPICS = 8;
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

/** What it shows beside its words. A source's page is only for a file, which has pages. */
const besideSchema = z.strictObject({
  example: text.nullable(),
  hasIcon: z.boolean(),
  source: z.strictObject({ id, page: z.int().positive().nullable() }).nullable(),
  underline: text.nullable(),
});

const besideField = besideSchema.default({
  example: null,
  hasIcon: false,
  source: null,
  underline: null,
});

const pictureFields = { draw: drawSchema.optional(), pictureId: id.nullable() };

/** `was` is what the person had in front of them, so nothing newer is written over. */
const keptSchema = z.strictObject({
  edit: z
    .strictObject({
      ...pictureFields,
      beside: besideField,
      content,
      was: z.strictObject({ beside: besideField, content, pictureId: id.nullable() }),
    })
    .optional(),
  id,
});

const askedSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("answer"), words: text }),
  z.strictObject({
    kind: z.literal("buddy"),
    suggestion: z.enum(["simpler", "deeper", "example"]),
  }),
]);

const answersField = z
  .array(z.strictObject({ asked: askedSchema, text }))
  .max(MAX_ANSWERS)
  .default([]);

/** Random, and made with it on their device: sent again, it's the one that's there already. */
const keyField = id;

const addedSchema = z.strictObject({
  ...pictureFields,
  /** What people get back on it, since it has no id to name yet. */
  answers: answersField,
  beside: besideField,
  content,
  key: keyField,
  kind: z.enum(StepKind),
});

/** All someone saw of a screen they delete: what changes since keeps it there. */
const seenScreenSchema = z.strictObject({
  /** What the company wrote for people to get back on it. */
  answers: answersField,
  beside: besideField,
  content,
  pictureId: id.nullable(),
});

const ideaSchema = z.strictObject({ about: text.nullable().default(null), label: text, text });

export const lessonDraftSchema = z.strictObject({
  /** What people get back there. `text` is null for one they deleted, `was` for one they added. */
  answers: z
    .array(
      z.strictObject({
        asked: askedSchema,
        placeId: id.meta({ description: "The screen, or the practice question" }),
        text: text.nullable(),
        was: z.string().nullable(),
      }),
    )
    .max(MAX_ANSWERS)
    .default([]),
  /** What the buddy drew for a screen, which only goes. */
  deletedDrawings: z.array(id).max(MAX_ANSWERS).default([]),
  ideas: z
    .strictObject({
      list: z.array(ideaSchema.extend({ from: z.int().nonnegative().optional() })).min(1),
      was: z.array(
        z.strictObject({
          about: z.string().nullable().default(null),
          label: z.string(),
          text: z.string(),
        }),
      ),
    })
    .refine(({ list, was }) => list.length <= Math.max(MAX_IDEAS, was.length))
    .optional(),
  lessonId: id,
  questions: z
    .array(
      z.union([
        z.strictObject({ content, id, was: content }),
        z.strictObject({
          id,
          isDeleted: z.literal(true),
          was: z.strictObject({ answers: answersField, content }),
        }),
        z.strictObject({ content, key: keyField }),
      ]),
    )
    .max(MAX_CHANGED_QUESTIONS)
    .default([]),
  /** The same press sent twice publishes once. */
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
  screens: z
    .strictObject({
      /** The screens they deleted. */
      deleted: z.array(z.strictObject({ id, was: seenScreenSchema })),
      /** All of the lesson, in the order they want it. */
      list: z.array(z.union([keptSchema, addedSchema])),
      /** The ids of the screens they saw, in order. */
      seen: z.array(id),
    })
    .refine((screens) => accountsForAll(screens))
    .refine(({ list, seen }) => list.length <= countAllowedScreens(seen.length)),
  /** What review and progress call what the lesson teaches. */
  topics: z
    .array(z.strictObject({ id, text, was: z.string() }))
    .max(MAX_TOPICS)
    .default([]),
});

/** What someone wrote over a lesson, sent whole when they press Publish. */
export type LessonDraft = z.input<typeof lessonDraftSchema>;
export type SentDraft = z.output<typeof lessonDraftSchema>;
