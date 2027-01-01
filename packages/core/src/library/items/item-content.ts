import { countedThingsSchema } from "@zoonk/ai/tasks/images/counted-things";
import {
  GENERATED_ITEM_SCHEMAS,
  type GeneratedItem,
  type ItemFormat,
  type NumericEntry,
  type OptionSelect,
  numericEntrySchema,
  optionSelectSchema,
} from "@zoonk/ai/tasks/items/item-schemas";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { isJsonObject, mapJsonStrings } from "@zoonk/utils/json";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { writtenItemSchema } from "../../exams/essays/writing-contract";
import { shuffleAnswerOptions, stripOptionLabels } from "../_utils/answer-options";
import { ANY_NUMBER } from "./_utils/numeric-entry";

const quotedField = { quoted: z.literal(true).optional() };

const storedVisual = { visual: lessonVisualSchema.nullable() };

/** As its screen asked for it. `assetId` is null until it's drawn, and nobody is asked the question before that. */
const heardPictureSchema = z.object({
  alt: z.string(),
  assetId: uuidSchema().nullable(),
  counted: countedThingsSchema.optional(),
  prompt: z.string(),
});

export type HeardPicture = z.infer<typeof heardPictureSchema>;

/**
 * A question for a child who doesn't read yet, whose text, options and reasons are what a voice says. `picture` is
 * what it's about besides its answers, and `words` the few it shows written, which nobody has to read.
 */
export const heardQuestionSchema = z.object({
  picture: heardPictureSchema.nullable(),
  words: z.string().nullable(),
});

const choiceSchema = GENERATED_ITEM_SCHEMAS.multipleChoice.shape.options.element;

/** What a multiple choice has besides what its writer said of it. */
export const choiceExtras = {
  heard: heardQuestionSchema.optional(),
  options: z.array(choiceSchema.extend({ picture: heardPictureSchema.optional() })).min(2),
};

const ITEM_CONTENT_SCHEMAS = {
  essay: GENERATED_ITEM_SCHEMAS.essay
    .omit({ difficulty: true, format: true })
    .extend({ writing: writtenItemSchema.optional() }),
  matchPairs: GENERATED_ITEM_SCHEMAS.matchPairs.omit({ difficulty: true, format: true }),
  multipleChoice: GENERATED_ITEM_SCHEMAS.multipleChoice
    .omit({ difficulty: true, format: true })
    .extend({ ...quotedField, ...storedVisual, ...choiceExtras, select: optionSelectSchema }),
  numeric: GENERATED_ITEM_SCHEMAS.numeric
    .omit({ difficulty: true, format: true })
    .extend({ entry: numericEntrySchema }),
  order: GENERATED_ITEM_SCHEMAS.order.omit({ difficulty: true, format: true }),
  spoken: GENERATED_ITEM_SCHEMAS.spoken.omit({ difficulty: true, format: true }),
  trueFalse: GENERATED_ITEM_SCHEMAS.trueFalse
    .omit({ difficulty: true, format: true })
    .extend({ ...quotedField, ...storedVisual }),
  typed: GENERATED_ITEM_SCHEMAS.typed.omit({ difficulty: true, format: true }).extend(storedVisual),
} as const satisfies Record<ItemFormat, z.ZodType>;

function storedAs<Format extends ItemFormat>(format: Format) {
  return z.object({ content: ITEM_CONTENT_SCHEMAS[format], format: z.literal(format) });
}

/** A question as it's kept, whatever its format. */
export const storedItemSchema = z.discriminatedUnion("format", [
  storedAs("essay"),
  storedAs("matchPairs"),
  storedAs("multipleChoice"),
  storedAs("numeric"),
  storedAs("order"),
  storedAs("spoken"),
  storedAs("trueFalse"),
  storedAs("typed"),
]);

export type ParsedItemContent = z.infer<typeof storedItemSchema>;

export function isQuotedItem(content: unknown): boolean {
  return isJsonObject(content) && content.quoted === true;
}

const DIFFICULTY_SCALE = { easy: -1, hard: 1, medium: 0 } as const;

export function isOwnWording(key: string): boolean {
  return key !== "context";
}

function replaceOwnEmDashes<Content extends Record<string, unknown>>(content: Content): Content {
  const replaced = Object.fromEntries(
    Object.entries(content).map(([key, value]) => [
      key,
      isOwnWording(key) ? mapJsonStrings(value, replaceEmDashes) : value,
    ]),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only strings change, so the content keeps its shape.
  return replaced as Content;
}

export type ItemAnswerFormat = { entry?: NumericEntry; select?: OptionSelect };

function withAnswerFormat<Content extends object>({
  content,
  entry = ANY_NUMBER,
  format,
  select = 1,
}: ItemAnswerFormat & { content: Content; format: ItemFormat }) {
  if (format === "multipleChoice") {
    return { ...content, select };
  }

  return format === "numeric" ? { ...content, entry } : content;
}

export function normalizeItem(
  item: GeneratedItem,
  {
    citesSource = false,
    quoted = false,
    ...answerFormat
  }: ItemAnswerFormat & { citesSource?: boolean; quoted?: boolean } = {},
) {
  const { difficulty, format, ...generated } = item;
  const written = quoted || citesSource ? generated : replaceOwnEmDashes(generated);

  const labeled =
    "options" in written ? { ...written, options: stripOptionLabels(written.options) } : written;

  const content = withAnswerFormat({ ...answerFormat, content: labeled, format });

  return {
    content: quoted ? { ...content, quoted: true } : content,
    difficulty: DIFFICULTY_SCALE[difficulty],
    format,
  };
}

export function toStoredItem(item: GeneratedItem, options?: Parameters<typeof normalizeItem>[1]) {
  const stored = normalizeItem(item, options);
  const { content } = stored;
  const keepsOrder = options?.quoted || ("fixedOrder" in content && content.fixedOrder);

  return "options" in content && !keepsOrder
    ? { ...stored, content: { ...content, options: shuffleAnswerOptions(content.options) } }
    : stored;
}

/** Throws on invalid stored content, which indicates corrupted data. */
export function parseItemContent({
  content,
  format,
}: {
  content: unknown;
  format: ItemFormat;
}): ParsedItemContent {
  const parsed: unknown = ITEM_CONTENT_SCHEMAS[format].parse(content);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The schema was picked by `format`, so the parsed content belongs to that format.
  return { content: parsed, format } as ParsedItemContent;
}
