import "server-only";
import { type CountedThings } from "@zoonk/ai/tasks/images/counted-things";
import { type ImageSceneParams } from "@zoonk/ai/tasks/images/image-scene";
import { describeImageScene, toCountedScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas, getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { type ContentStage, db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { buildImageReuseKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { reportFailure } from "@zoonk/utils/logger";
import { type PrivateTo, getPrivateReaderId } from "../../private-to";
import { resolvePicture } from "../resolve-picture";
import { drawImage } from "./draw-image";
import { canStorePicture } from "./picture-store";
import { planLibraryImageScene } from "./plan-library-image";
import { saveImageAsset } from "./save-image-asset";

export type ImageAnalytics = ImageSceneParams["analytics"];

export type LibraryImageRequest = PrivateTo & {
  request: string;
  alt?: string | null;
  canvas?: ImageCanvas;
  /** How many of one thing, laid out by code from its icon. */
  counted?: CountedThings;
  redraw?: string;
  screenText?: string | null;
  context?: string | null;
  language: string;
  /** The age of the readers, and of the people drawn for them. */
  stage?: ContentStage | null;
  category: string | null;
  textAllowed: boolean;
  /** What the lesson's pictures share, each with its one look. */
  things?: ImageSceneParams["things"];
  numberedParts?: readonly string[] | null;
  analytics?: ImageAnalytics;
};

export type LibraryPicture = { assetId: string; drawn: boolean };

export async function prepareLibraryImage({
  alt,
  analytics,
  canvas = "landscape",
  context,
  counted,
  language,
  numberedParts,
  ownerId,
  request,
  redraw,
  screenText,
  stage,
  teamId,
  textAllowed,
  things,
}: LibraryImageRequest) {
  const readerId = getPrivateReaderId({ ownerId, teamId });

  if (!canStorePicture(readerId)) {
    return null;
  }

  const scene = counted
    ? toCountedScene(counted)
    : await planLibraryImageScene({
        alt,
        analytics,
        context,
        language,
        numberedParts,
        request,
        screenText,
        stage,
        textAllowed,
        things,
      });

  if (scene.kind === "standardSymbol") {
    return null;
  }

  const prompt = describeImageScene(scene);
  const labelLanguage = !numberedParts?.length && scene.labels.length > 0 ? language : null;

  return {
    analytics,
    canvas,
    labelLanguage,
    language,
    ownerId,
    prompt,
    reuseKey: scopeIdentityKey({
      key: buildImageReuseKey({
        alt: alt ?? null,
        canvas,
        language: labelLanguage,
        prompt: redraw ? JSON.stringify([redraw, prompt]) : prompt,
        stage,
      }),
      ownerId: readerId,
    }),
    scene,
    teamId,
  };
}

/**
 * Only the very same scene reuses a picture, so a step run again draws once. A picture planned for
 * other words fits this screen's only by luck (its labels, colors and parts differ), and drawing
 * one costs about a cent, so nothing searches for a similar one.
 *
 * The caller must dispatch the background image check when the returned picture is newly drawn.
 * Only the call that stored it says so, even when another drew the same scene at once, so each
 * picture is checked, and repaired, once.
 */
export async function renderLibraryImage({
  alt,
  category,
  plan: { analytics, canvas, labelLanguage, language, ownerId, prompt, reuseKey, scene, teamId },
  corrections,
}: Pick<LibraryImageRequest, "alt" | "category"> & {
  plan: NonNullable<Awaited<ReturnType<typeof prepareLibraryImage>>>;
  corrections: readonly string[];
}): Promise<LibraryPicture | { flaw: string } | null> {
  const existing = await db.query.mediaAssets.findFirst({
    columns: { id: true },
    where: { reuseKey },
  });

  if (existing) {
    return { assetId: existing.id, drawn: false };
  }

  const palette = getImagePalette(category);

  const drawn = await drawImage({ alt, analytics, canvas, corrections, language, palette, scene });

  if ("flaw" in drawn) {
    return drawn;
  }

  const { data: saved, error } = await safeAsync(() =>
    saveImageAsset({
      alt: alt ?? null,
      image: drawn.image,
      // Code counted them, so nobody has to count them again.
      isChecked: Boolean(scene.counted),
      language: labelLanguage,
      ownerId,
      palette: palette.key,
      prompt,
      provenance: drawn.provenance,
      reuseKey,
      scene: drawn.scene,
      teamId,
    }),
  );

  if (error) {
    reportFailure("Lesson picture could not be saved", { error, key: "saveAsset" });
    return null;
  }

  return { assetId: saved.row.id, drawn: saved.created };
}

export async function drawLibraryImage(input: LibraryImageRequest) {
  return resolvePicture(input, { prepare: prepareLibraryImage, render: renderLibraryImage });
}
