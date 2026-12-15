import "server-only";
import { type ImageSceneParams, generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { type ImageScene, describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas, getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { resolveLibraryIdentity } from "../../identity/resolve-library-identity";
import { resolvePicture } from "../resolve-picture";
import { BLANK_FRAME, drawImage } from "./draw-image";
import { canStorePicture } from "./picture-store";
import { saveImageAsset } from "./save-image-asset";

export type ImageAnalytics = ImageSceneParams["analytics"];

export type LibraryImageRequest = {
  request: string;
  alt?: string | null;
  canvas?: ImageCanvas;
  screenText?: string | null;
  context?: string | null;
  language: string;
  category: string | null;
  textAllowed: boolean;
  numberedParts?: readonly string[] | null;
  ownerId: string | null;
  analytics?: ImageAnalytics;
};

export type LibraryPicture = { assetId: string; drawn: boolean };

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
  language,
  numberedParts,
  request,
  screenText,
  textAllowed,
}: Pick<
  LibraryImageRequest,
  | "alt"
  | "analytics"
  | "context"
  | "language"
  | "numberedParts"
  | "request"
  | "screenText"
  | "textAllowed"
>) {
  const parts = numberedParts ?? [];

  const { data: planned } = await generateImageScene({
    alt,
    analytics,
    context,
    language,
    request:
      parts.length > 0
        ? `${request}\nShow each of these parts clearly: ${parts.join("; ")}.`
        : request,
    screenText,
    textAllowed: textAllowed && parts.length === 0,
  });

  return parts.length > 0 ? { ...planned, labels: numberLabels(parts) } : planned;
}

export async function prepareLibraryImage({
  alt,
  analytics,
  canvas = "landscape",
  context,
  language,
  numberedParts,
  ownerId,
  request,
  screenText,
  textAllowed,
}: LibraryImageRequest) {
  if (!canStorePicture(ownerId)) {
    return null;
  }

  const scene = await planLibraryImageScene({
    alt,
    analytics,
    context,
    language,
    numberedParts,
    request,
    screenText,
    textAllowed,
  });

  const parts = numberedParts ?? [];
  const prompt = describeImageScene(scene);
  const hasLabels = parts.length === 0 && scene.labels.length > 0;

  return {
    identity: {
      analytics,
      request: {
        canvas,
        hasLabels,
        kind: "image" as const,
        language,
        ownerId,
        prompt,
        textAllowed,
      },
    },
    scene,
  };
}

/**
 * The caller must dispatch the background image check when the returned picture is newly drawn.
 * Only the call that stored it says so, even when another drew the same scene at once, so each
 * picture is checked, and repaired, once.
 */
export async function renderLibraryImage({
  alt,
  category,
  plan: {
    scene,
    identity: {
      analytics,
      request: { canvas, hasLabels, language, ownerId, prompt },
    },
  },
  resolution,
  correctBlank,
}: Pick<LibraryImageRequest, "alt" | "category"> & {
  plan: NonNullable<Awaited<ReturnType<typeof prepareLibraryImage>>>;
  resolution: Awaited<ReturnType<typeof resolveLibraryIdentity>>;
  correctBlank: boolean;
}): Promise<LibraryPicture | "blank" | null> {
  if (resolution.kind === "existing") {
    return { assetId: resolution.id, drawn: false };
  }

  const palette = getImagePalette(category);

  const drawn = await drawImage({
    analytics,
    attempts: 1,
    canvas,
    language,
    palette,
    scene,
    ...(correctBlank && { corrections: [BLANK_FRAME] }),
  });

  if (!drawn) {
    return "blank";
  }

  const { data: saved, error } = await safeAsync(() =>
    saveImageAsset({
      alt: alt ?? null,
      image: drawn.image,
      language: hasLabels ? language : null,
      ownerId,
      palette: palette.key,
      prompt,
      provenance: drawn.provenance,
      reuseKey: resolution.identityKey,
      scene,
    }),
  );

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "saveAsset" });
    return null;
  }

  return { assetId: saved.row.id, drawn: saved.created };
}

export async function drawLibraryImage(input: LibraryImageRequest) {
  return resolvePicture(input, {
    prepare: prepareLibraryImage,
    render: renderLibraryImage,
    resolve: resolveLibraryIdentity,
  });
}
