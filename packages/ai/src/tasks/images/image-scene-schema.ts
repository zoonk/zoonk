import { z } from "zod";

const IMAGE_SCENE_LIMITS = { maxLabels: 12, maxSupportingObjects: 2 } as const;

const IMAGE_SCENE_LAYOUTS = ["single", "comparison", "sequence"] as const;

const imageKindSchema = z.enum(["diagram", "illustration", "standardSymbol"]);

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
/** Scene fields are joined into sentences, so their own trailing periods are dropped. */
function cleanText(value: string): string {
  return value.trim().replace(/[.\s]+$/u, "");
}

function toOptionalText(value: string | null): string | null {
  return cleanText(value ?? "") || null;
}

/**
 * No label is dropped for its length: the picture's alt reads every text to learners, so a picture
 * drawn without one is rejected by its check however often it's redrawn.
 */
export function normalizeImageScene(
  scene: Omit<ImageScene, "labels"> & Partial<Pick<ImageScene, "labels">>,
): ImageScene {
  const labels = (scene.labels ?? [])
    .map((label) => ({ target: label.target.trim(), text: label.text.trim() }))
    .filter((label) => label.text.length > 0)
    .slice(0, IMAGE_SCENE_LIMITS.maxLabels);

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
