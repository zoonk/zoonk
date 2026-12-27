import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { iconNeedSchema } from "../library/marks/step-marks";

const key = z.string().min(1);
const quotes = z.object({ example: z.string().nullable(), underline: z.string().nullable() });

const clipIdentity = z.object({
  language: z.string(),
  model: z.enum(["AlphabetCard", "Sentence", "Word"]),
  reading: z
    .object({
      ipa: z.string().optional(),
      learnerLanguage: z.string(),
      pronunciation: z.string().nullable(),
      romanization: z.string().nullable(),
      translation: z.string(),
    })
    .optional(),
  text: z.string(),
});

type Quotes = z.infer<typeof quotes>;

/**
 * What a screen's example box and underline become once its fix applies: the quotes it keeps, with
 * new ones only where it has none, except a screen asked to mark again, whose new example box
 * replaces its own. Without a new one, as when marking failed or framed nothing, it keeps what it has.
 */
export function applyMarkedQuotes({
  kept,
  marked,
  remarked,
}: {
  kept: Quotes;
  marked?: Quotes;
  remarked: boolean;
}): Quotes {
  return {
    example: (remarked ? marked?.example : null) ?? kept.example ?? marked?.example ?? null,
    underline: kept.underline ?? marked?.underline ?? null,
  };
}

/** A Step fix's marks, shown beside the screen it rewrites. */
export function stepMarksKey(stepId: string): string {
  return `marks:${stepId}`;
}

export function clipMediaKey({
  language,
  model,
  reading,
  text,
}: z.infer<typeof clipIdentity>): string {
  return reading
    ? JSON.stringify([model, language, text, reading.ipa, reading.romanization])
    : `${model}:${language}:${text}`;
}

export const iconDrawingSchema = z.object({
  generatedAt: z.iso.datetime(),
  model: z.string(),
  promptVersion: z.string(),
  smallUrl: z.url(),
  styleVersion: z.int(),
  url: z.url(),
});

export type IconDrawing = z.infer<typeof iconDrawingSchema>;

export function iconMediaKey(iconId: string): string {
  return `icon:${iconId}`;
}

const needSchema = z.discriminatedUnion("kind", [
  clipIdentity.extend({ key, kind: z.literal("clip"), orgSlug: z.string().optional() }),
  z.object({
    alt: z.string().optional(),
    category: z.string().optional(),
    context: z.string().optional(),
    key,
    kind: z.literal("picture"),
    language: z.string(),
    numberedParts: z.array(z.string()).optional(),
    request: z.string(),
    /** Set only in a language course, whose pictures carry no words. */
    withoutText: z.literal(true).optional(),
  }),
  /** A library icon drawn again from its name and tags. */
  z.object({ key, kind: z.literal("icon"), need: iconNeedSchema }),
  z.object({
    /** The lesson map as the fix leaves it, since each idea's icon differs from the others'. */
    ideas: z.array(
      z.object({ iconId: uuidSchema().nullable(), label: z.string().nullable(), text: z.string() }),
    ),
    index: z.int(),
    key,
    kind: z.literal("ideaIcon"),
    language: z.string(),
    lessonTitle: z.string(),
  }),
  z.object({
    /** The quotes each screen keeps because they still fit; marking fills only the rest. */
    kept: z.array(quotes),
    key,
    kind: z.literal("marks"),
    language: z.string(),
    lessonTitle: z.string(),
    screens: z.array(
      z.object({
        hasVisual: z.boolean(),
        kind: z.enum(["explanation", "workedExample"]),
        text: z.string(),
        title: z.string().nullable(),
      }),
    ),
  }),
]);

const producedSchema = z.discriminatedUnion("kind", [
  z.object({
    key,
    kind: z.literal("clip"),
    provenance: z.object({
      generatedAt: z.string(),
      model: z.string(),
      promptVersion: z.string(),
      runId: z.string(),
    }),
    url: z.url(),
  }),
  z.object({ key, kind: z.literal("picture"), mediaAssetId: uuidSchema(), url: z.url() }),
  iconDrawingSchema.extend({ key, kind: z.literal("icon") }),
  /** Null when the idea goes without an icon, as one in a lesson may. */
  z.object({
    iconId: uuidSchema().nullable(),
    key,
    kind: z.literal("ideaIcon"),
    url: z.url().nullable(),
  }),
  z.object({ key, kind: z.literal("marks"), screens: z.array(quotes) }),
]);

const contentFixMediaSchema = z.array(
  z.object({
    need: needSchema,
    /** What the check found wrong with a failed picture, so its request can be reworded. */
    problems: z.array(z.string()).optional(),
    result: z.union([producedSchema, z.literal("failed")]).nullable(),
  }),
);

export type ContentFixMediaNeed = z.infer<typeof needSchema>;
export type ProducedContentFixMedia = z.infer<typeof producedSchema>;
export type ContentFixMedia = z.infer<typeof contentFixMediaSchema>;

export function readContentFixMedia(value: unknown): ContentFixMedia {
  return contentFixMediaSchema.parse(value);
}

export function normalizeContentFixMediaNeed(need: ContentFixMediaNeed): ContentFixMediaNeed {
  return needSchema.parse(
    Object.fromEntries(Object.entries(need).filter(([, value]) => value !== undefined)),
  );
}

/**
 * A screen without its example box still teaches, so marks that can't be made, or that aren't
 * waited for, never hold a fix: the result marks nothing new, and each screen keeps the quotes that
 * still fit.
 */
export function withoutMarks(need: { key: string }): ProducedContentFixMedia {
  return { key: need.key, kind: "marks", screens: [] };
}
