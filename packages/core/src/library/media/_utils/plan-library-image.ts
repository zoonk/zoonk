import "server-only";
import { type ImageSceneParams, generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { type ImageScene, describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";

type PlanInput = Pick<
  ImageSceneParams,
  | "alt"
  | "analytics"
  | "context"
  | "findings"
  | "language"
  | "model"
  | "request"
  | "screenText"
  | "stage"
  | "textAllowed"
  | "useFallback"
> & { numberedParts?: readonly string[] | null };

function numberLabels(parts: readonly string[]): ImageScene["labels"] {
  return parts.map((part, index) => ({
    target: `pointing at the ${part}`,
    text: String(index + 1),
  }));
}

export async function planLibraryImageScene({
  alt,
  analytics,
  context,
  findings,
  language,
  model,
  numberedParts,
  request,
  screenText,
  stage,
  textAllowed,
  useFallback,
}: PlanInput) {
  const parts = numberedParts ?? [];

  const { data: planned } = await generateImageScene({
    alt,
    analytics,
    context,
    findings,
    language,
    model,
    request:
      parts.length > 0
        ? `${request}\nShow each of these parts clearly: ${parts.join("; ")}.`
        : request,
    screenText,
    stage,
    textAllowed: textAllowed && parts.length === 0,
    useFallback,
  });

  return parts.length > 0 ? { ...planned, labels: numberLabels(parts) } : planned;
}

const KEEP_DETAILS =
  "Keep every detail above that ALT leaves out. When it shows several things and ALT describes only one of them, draw that one alone.";

/**
 * A question's alt leaves out its answer on purpose, so the scene that failed is the only place
 * left that says what the picture must show. Labels stay as they were: screens and questions point
 * at them.
 */
export async function planSceneAgain({
  alt,
  analytics,
  findings,
  language,
  model,
  scene,
  useFallback,
}: Pick<ImageSceneParams, "alt" | "analytics" | "language" | "model" | "useFallback"> & {
  findings: readonly string[];
  scene: ImageScene;
}): Promise<ImageScene> {
  const { data } = await generateImageScene({
    alt,
    analytics,
    findings,
    language,
    model,
    request: `${describeImageScene(scene)}\n${KEEP_DETAILS}`,
    textAllowed: scene.labels.length > 0,
    useFallback,
  });

  return { ...data, labels: scene.labels };
}
