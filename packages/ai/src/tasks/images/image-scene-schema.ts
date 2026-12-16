import { z } from "zod";

/**
 * Numbers and prices don't count as words, so "you pay $60" is two. Six labels let a whole show the
 * parts its screen names while an image model still writes each one legibly. Code sets a diagram's
 * labels, so it carries one for each of its marks.
 */
const IMAGE_SCENE_LIMITS = {
  maxLabelWords: 4,
  maxLabels: { diagram: 12, illustration: 6 },
  maxSupportingObjects: 2,
} as const;

const IMAGE_SCENE_LAYOUTS = ["single", "comparison", "sequence"] as const;

const imageKindSchema = z.enum(["diagram", "illustration"]);

const imageLabelSchema = z.object({
  /** In English; "on the old price tag" for an object's own text. */
  target: z.string(),
  /** Exactly as it appears in the image, in the lesson's language. */
  text: z.string(),
});

/**
 * Everything but the labels is in English: image models follow English best, and an image without
 * text is then one scene for every language.
 */
export const imageSceneSchema = z.object({
  focalObject: z.string(),
  /** A diagram is calculated and drawn by code, an illustration by an image model, as are scenes without it. */
  kind: imageKindSchema.optional(),
  labels: z.array(imageLabelSchema),
  layout: z.enum(IMAGE_SCENE_LAYOUTS),
  motion: z.string().nullable(),
  relation: z.string().nullable(),
  supportingObjects: z.array(z.string()),
});

export type ImageScene = z.infer<typeof imageSceneSchema>;

/** A picture that can't carry text is never asked for labels, and who draws it is decided last, from the planned scene. */
export function imageSceneAnswerSchema(textAllowed: boolean) {
  return imageSceneSchema
    .omit({ kind: true, ...(!textAllowed && { labels: true }) })
    .extend({ kind: imageKindSchema });
}
type ImageLabel = z.infer<typeof imageLabelSchema>;

const LETTER_PATTERN = /\p{L}/u;

function countWords(text: string): number {
  return text.split(/\s+/u).filter((token) => LETTER_PATTERN.test(token)).length;
}

/** Scene fields are joined into sentences, so their own trailing periods are dropped. */
function cleanText(value: string): string {
  return value.trim().replace(/[.\s]+$/u, "");
}

function toOptionalText(value: string | null): string | null {
  return cleanText(value ?? "") || null;
}

function isShortLabel(label: ImageLabel): boolean {
  return label.text.length > 0 && countWords(label.text) <= IMAGE_SCENE_LIMITS.maxLabelWords;
}

/**
 * A label that is too long is dropped: long text in an image is where spelling errors come from.
 */
export function normalizeImageScene(
  scene: Omit<ImageScene, "labels"> & Partial<Pick<ImageScene, "labels">>,
): ImageScene {
  const labels = (scene.labels ?? [])
    .map((label) => ({ target: label.target.trim(), text: label.text.trim() }))
    .filter((label) => isShortLabel(label))
    .slice(0, IMAGE_SCENE_LIMITS.maxLabels[scene.kind ?? "illustration"]);

  return {
    focalObject: cleanText(scene.focalObject),
    ...(scene.kind && { kind: scene.kind }),
    labels,
    layout: scene.layout,
    motion: toOptionalText(scene.motion),
    relation: toOptionalText(scene.relation),
    supportingObjects: scene.supportingObjects
      .map((item) => cleanText(item))
      .filter(Boolean)
      .slice(0, IMAGE_SCENE_LIMITS.maxSupportingObjects),
  };
}

/** The same fields always give the same text, so the same scene gets the same key. */
export function describeImageScene(scene: ImageScene): string {
  const labels = scene.labels.map((label) => `"${label.text}" ${label.target}`);

  return [
    scene.kind === "diagram" && "Drawn as an exact diagram.",
    `Layout: ${scene.layout}.`,
    `Focal object: ${scene.focalObject}.`,
    scene.supportingObjects.length > 0 &&
      `Supporting objects: ${scene.supportingObjects.join("; ")}.`,
    scene.relation && `Relation: ${scene.relation}.`,
    scene.motion && `Motion: ${scene.motion}.`,
    labels.length > 0 ? `Labels: ${labels.join("; ")}.` : "No text.",
  ]
    .filter(Boolean)
    .join(" ");
}
