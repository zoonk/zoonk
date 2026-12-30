import { GENERATED_ITEM_SCHEMAS } from "@zoonk/ai/tasks/items/item-schemas";
import { StepKind } from "@zoonk/db";
import { z } from "zod";
import { screenQuestionSchema } from "../../../library/lessons/_utils/screen-question-item";
import { stepImageRequestSchema } from "../../../library/steps/contract/content-schemas";
import { idSchema } from "../fix-handler";
import { sourcePageSchema } from "../source-page";
import { romanizationSchema } from "../vocabulary-row";
import { MAX_WRITTEN_SCREENS } from "./limits";

const stepKind = z.enum(StepKind);
const text = z.string().trim().min(1);
const texts = z.array(text);
const content = z.record(z.string(), z.json());

const wordFields = z.object({
  distractors: texts,
  note: text.nullable().optional(),
  translation: text,
});

const sentenceFields = z.object({
  distractors: texts,
  explanation: text,
  otherSentenceOrders: texts,
  otherTranslationOrders: texts,
  translation: text,
  translationDistractors: texts,
});

const vocabularyIdentity = {
  audioUrl: z.string().nullable(),
  id: idSchema,
  organizationId: idSchema,
  romanization: z.string().nullable(),
};

const word = z.object({
  pronunciation: z.string().nullable().default(null),
  pronunciationTip: z.string().nullable().default(null),
  ...vocabularyIdentity,
  distractors: z.array(z.string()),
  note: z.string().nullable(),
  translation: z.string(),
  word: z.string(),
});

const sentence = z.object({
  ...vocabularyIdentity,
  distractors: z.array(z.string()),
  explanation: z.string(),
  ordersOwedAt: z.string().nullable(),
  otherSentenceOrders: z.array(z.string()),
  otherTranslationOrders: z.array(z.string()),
  sentence: z.string(),
  translation: z.string(),
  translationDistractors: z.array(z.string()),
});

const idea = z.union([
  z.strictObject({ from: z.int().nonnegative() }),
  z.strictObject({
    /** null takes it off. */
    about: text.nullable().optional(),
    from: z.int().nonnegative().optional(),
    label: text,
    text,
  }),
]);

const numeric = GENERATED_ITEM_SCHEMAS.numeric
  .pick({ context: true, math: true, question: true })
  .extend({ correctReason: text });

/** What someone typed there, or which of the buddy's suggestions they tapped. */
const asked = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("answer"), words: text }),
  z.strictObject({
    kind: z.literal("buddy"),
    suggestion: z.enum(["simpler", "deeper", "example"]),
  }),
]);

const common = {
  /**
   * By hand only: what people get back on the screen, written with it. null takes one out, and an
   * answer nobody names stays as a kept screen's do.
   */
  answers: z.array(z.strictObject({ asked, text: text.nullable() })).optional(),
  /** A real picture the company sent, in place of one that's drawn or already in a lesson. */
  attachment: z.strictObject({ alt: text, id: idSchema }).optional(),
  citation: z.strictObject({ page: sourcePageSchema, sourceId: idSchema }).nullable().optional(),
  content: content.optional(),
  /** By hand only: what the buddy drew there that goes. */
  droppedDrawings: z.array(idSchema).optional(),
  /** Sentences of an explanation or worked example that stand out: one framed, one underlined. */
  highlight: z
    .strictObject({ example: text.nullable().optional(), underline: text.nullable().optional() })
    .optional(),
  /** Only taken off: an icon comes from the library's drawings. */
  icon: z.null().optional(),
  idea: z.int().nonnegative().nullable().optional(),
  mediaAssetId: idSchema.nullable().optional(),
  picture: stepImageRequestSchema.optional(),
};

const kept = z.strictObject({ ...common, id: idSchema, remark: z.literal(true).optional() });

const added = z.strictObject({
  ...common,
  /** By hand only: what the screen goes by, so sending it again finds it instead of adding another. */
  key: idSchema.optional(),
  kind: stepKind,
  numeric: numeric.optional(),
  sentence: text.optional(),
  skillId: idSchema.optional(),
  /** Practice and review ask a multiple-choice check too, unless it needs the lesson's other screens. */
  standsAlone: z.boolean().optional(),
  word: text.optional(),
});

/** A whole lesson, for one that's being added. */
export const writtenScreensFields = {
  ideas: z
    .array(z.strictObject({ label: text, text }))
    .min(1)
    .optional(),
  screens: z.array(added).min(1).max(MAX_WRITTEN_SCREENS).optional(),
};

export const setScreensSchema = z.strictObject({
  ideas: z.array(idea).min(1).optional(),
  screens: z.array(z.union([kept, added])).min(1),
  sentences: z
    .array(
      z.union([
        sentenceFields.partial().extend({ id: idSchema }).strict(),
        sentenceFields
          .extend({ key: text, romanization: romanizationSchema, sentence: text })
          .strict(),
      ]),
    )
    .optional(),
  /** 0 for a lesson nobody wrote yet. */
  version: z.int().nonnegative(),
  words: z
    .array(
      z.union([
        wordFields.partial().extend({ id: idSchema }).strict(),
        wordFields
          .extend({
            key: text,
            pronunciation: text.optional(),
            pronunciationTip: text.nullable().optional(),
            readingIpa: text.optional(),
            romanization: romanizationSchema,
            word: text,
          })
          .strict(),
      ]),
    )
    .optional(),
});

const partSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);

/** `[x, y, width, height]` on the drawing, as whoever cropped it says them. */
export const drawingPartsSchema = z.strictObject({
  looks: z.array(partSchema),
  parts: z.record(z.string(), partSchema),
});

/** What a program and its words may weigh, far past any lesson's. */
const MOST_PROGRAM = 60_000;

/** The words are read by the lesson's own check, which says what's wrong in the writer's terms. */
export const drawingFields = {
  parts: drawingPartsSchema.nullable(),
  program: z.string().min(1).max(MOST_PROGRAM),
  words: z.record(z.string(), z.json()),
};

export const drawingProposalSchema = z.strictObject({
  id: idSchema,
  model: z.literal("Lesson"),
  setDrawing: z.strictObject({ ...drawingFields, version: z.int().positive() }),
});

const provenance = z
  .object({
    generatedAt: z.iso.datetime(),
    model: z.string(),
    promptVersion: z.string(),
    runId: z.string(),
  })
  .nullable();

const screen = z.object({
  content,
  contractVersion: z.int(),
  id: idSchema,
  itemId: idSchema.nullable(),
  kind: stepKind,
  marks: z.json(),
  mediaAssetId: idSchema.nullable(),
  optionPictures: z.array(z.object({ mediaAssetId: idSchema, optionId: z.string() })),
  originId: idSchema.nullable().default(null),
  pictureAvailableAt: z.string().nullable(),
  /** Fixes stored before the daily redraw counted tries have none. */
  pictureRedraws: z.int().nonnegative().default(0),
  pictureRemovedAt: z.string().nullable(),
  position: z.int(),
  provenance,
  sentenceId: idSchema.nullable(),
  skillId: idSchema.nullable(),
  sourceId: idSchema.nullable(),
  sourcePage: z.int().nullable(),
  sources: z.array(z.object({ contentHash: z.string().nullable(), sourceId: idSchema })),
  wordId: idSchema.nullable(),
});

export const snapshotSchema = z.object({
  screens: z.array(screen),
  sentences: z.array(sentence),
  summary: z.json(),
  version: z.int(),
  words: z.array(word),
});
const mediaLink = z.discriminatedUnion("target", [
  z.object({ key: text, position: z.int(), target: z.literal("picture") }),
  z.object({ key: text, position: z.int(), target: z.literal("alphabet") }),
  z.object({ key: text, position: z.int(), target: z.literal("idea") }),
  z.object({
    key: text,
    positions: z.array(z.int()),
    /** Screens asked to mark again, whose example box the new one replaces. */
    remarked: z.array(z.int()).optional(),
    target: z.literal("marks"),
  }),
  z.object({
    create: z.boolean(),
    id: idSchema,
    key: text,
    language: text,
    readingKey: text.optional(),
    readingLanguage: text.optional(),
    target: z.enum(["word", "sentence"]),
  }),
]);

export type ScreenMediaLink = z.infer<typeof mediaLink>;

/** A real picture that goes live with a change, by the digests of exactly the files reviewed. */
const attachedSchema = z.object({
  clipDigest: z.string().nullable(),
  digest: z.string(),
  id: idSchema,
  /** Its lesson is the team's, so its copy is too. */
  teamOnly: z.boolean(),
});

export type Attached = z.infer<typeof attachedSchema>;

export const storedScreensSchema = z.object({
  after: snapshotSchema,
  attached: z.array(attachedSchema).optional(),
  before: snapshotSchema,
  changedSentenceIds: z.array(idSchema),
  changedWordIds: z.array(idSchema),
  droppedDrawings: z.array(idSchema).optional(),
  /** For a lesson drawn again: which screen each new one was, in order, and null for an added one. */
  from: z.array(idSchema.nullable()).optional(),
  id: idSchema,
  mediaLinks: z.array(mediaLink).optional(),
  model: z.literal("Lesson"),
  newItems: z.array(z.object({ id: idSchema, question: screenQuestionSchema, skillId: idSchema })),
  op: z.literal("setScreens"),
  proposal: setScreensSchema.nullable(),
  /** For an undo: the screens it puts back, in order, and what the change it undoes did. */
  restores: z
    .object({
      dropped: z.array(idSchema),
      ids: z.array(idSchema),
      /** The screen each current one took the place of, in order, and whether it still said the same. */
      places: z.array(z.object({ id: idSchema.nullable(), isSame: z.boolean() })),
      said: z.array(z.object({ after: z.string().nullable(), asked, place: z.int() })),
    })
    .optional(),
  /** What people get back on a screen of the new version, where a person wrote it with the screen. */
  said: z
    .array(
      z.object({
        after: z.string().nullable(),
        asked,
        before: z.string().nullable(),
        screenId: idSchema,
      }),
    )
    .optional(),
  /** What the company wrote on a screen that goes, which goes with it. */
  taken: z.array(z.object({ asked, screenId: idSchema, text: z.string() })).optional(),
});

/** What the company wrote for people to get back on something. */
export const companyAnswersSchema = z.array(z.object({ asked, text: z.string() }));
export type CompanyAnswers = z.infer<typeof companyAnswersSchema>;

export type Screen = z.infer<typeof screen>;
export type ScreenSnapshot = z.infer<typeof snapshotSchema>;
export type ScreenList = z.infer<typeof setScreensSchema>;
export type StoredScreens = z.infer<typeof storedScreensSchema>;

/** Every row a screen list points at. A screen's content holds only option ids, which are its own, and `key` is one that isn't there yet. */
export function rowsNamedIn({
  screens,
  sentences,
  words,
}: Pick<ScreenList, "screens" | "sentences" | "words">) {
  return [
    ...screens.map(({ content: _content, ...entry }) => {
      const { key: _key, ...named } = { key: undefined, ...entry };
      return named;
    }),
    ...[...(sentences ?? []), ...(words ?? [])].map((row) => ("id" in row ? row.id : null)),
  ];
}
