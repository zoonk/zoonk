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
  | "things"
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
  things,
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
    things,
    useFallback,
  });

  return parts.length > 0 ? { ...planned, labels: numberLabels(parts) } : planned;
}

/**
 * A picture that fails its check usually followed a plan that contradicts its alt, so redrawing
 * that plan fails the same way. Labels stay as they were: screens and questions point at them.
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
    request: alt ?? describeImageScene(scene),
    textAllowed: scene.labels.length > 0,
    things: scene.board?.things,
    useFallback,
  });

  return { ...data, labels: scene.labels };
}
