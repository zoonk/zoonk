import { z } from "zod";
import { type CountedThings, countedThingsSchema, describeCounted } from "./counted-things";
import { lessonMapSchema } from "./lesson-map-schema";

const IMAGE_SCENE_LIMITS = { maxLabels: 12, maxSupportingObjects: 2 } as const;

const IMAGE_SCENE_LAYOUTS = ["single", "comparison", "sequence"] as const;

const imageKindSchema = z.enum(["diagram", "illustration", "map", "standardSymbol"]);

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
  /** Drawn by code from one picture of the thing, never planned by a model. */
  counted: countedThingsSchema.nullish(),
  focalObject: z.string(),
  /**
   * A diagram is calculated and drawn by code, a map drawn by code from real map data, and an
   * illustration by an image model, as are scenes without it.
   */
  kind: imageKindSchema.optional(),
  labels: z.array(imageLabelSchema),
  layout: z.enum(IMAGE_SCENE_LAYOUTS),
  /** What a drawn map shows. */
  map: lessonMapSchema.optional(),
  motion: z.string().nullable(),
  relation: z.string().nullable(),
  supportingObjects: z.array(z.string()),
});

export type ImageScene = z.infer<typeof imageSceneSchema>;

/** A picture that can't carry text is never asked for labels, and who draws it is decided last, from the planned scene. */
export function imageSceneAnswerSchema(textAllowed: boolean) {
  return imageSceneSchema
    .omit({ counted: true, kind: true, map: true, ...(!textAllowed && { labels: true }) })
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
  scene: Omit<ImageScene, "counted" | "labels"> & Partial<Pick<ImageScene, "labels">>,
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

/** The scene of things to count, which needs no plan. */
export function toCountedScene(counted: CountedThings): ImageScene {
  return {
    counted,
    focalObject: counted.look,
    labels: [],
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: [],
  };
}

/** The same fields always give the same text, so the same scene gets the same key. */
export function describeImageScene(scene: ImageScene): string {
  if (scene.counted) {
    return `Drawn by code: ${describeCounted(scene.counted)}.`;
  }

  const labels = scene.labels.map((label) => `"${label.text}" ${label.target}`);

  return [
    scene.kind === "diagram" && "Drawn as an exact diagram.",
    scene.kind === "map" && "Drawn from real map data.",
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

/** The scene as the models that draw it in code read it, its labels listed apart from the rest. */
export function describeSceneInput({
  alt,
  corrections = [],
  palette,
  scene,
}: {
  alt?: string | null;
  corrections?: readonly string[];
  palette?: string;
  scene: ImageScene;
}): string {
  const text = scene.labels.map((label) => `- "${label.text}" ${label.target}`).join("\n");

  return [
    `SCENE: ${describeImageScene({ ...scene, labels: [] }).replace(/ No text\.$/u, "")}`,
    `ALT: ${alt || "none"}`,
    text ? `TEXT:\n${text}` : "TEXT: none",
    palette && `PALETTE:\n${palette}`,
    corrections.length > 0 &&
      `The last drawing was rejected for:\n${corrections.map((problem) => `- ${problem}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}
