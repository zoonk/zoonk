import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type ImageScene,
  describeImageScene,
  imageSceneSchema,
} from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas, getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { type Filter, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { logInfo } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag, getMediaAssetCacheTag } from "../../cache/tags";
import { readStoredFile } from "../../files/read-stored-file";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { lockItems } from "../items/lock-items";
import { getPrivateReaderId, toPrivateTo } from "../private-to";
import { drawImage, reviewImage } from "./_utils/draw-image";
import { type ImageAnalytics } from "./_utils/draw-library-image";
import { planSceneAgain } from "./_utils/plan-library-image";
import { type ImageAssetFile, uploadImageFile } from "./_utils/save-image-asset";
import { discardUnshownFile } from "./media-checks";

/** A new picture is already on its screen, or held back from it, until its check ends. */
const CHECK_TIER = chooseServiceTier({ wait: "soon" });

export type PictureRedraw = ImageAssetFile & {
  provenance: LibraryProvenance;
  reuseKey: string;
  scene: ImageScene;
};

export type ImageAssetCheck =
  | { status: "missing" | "passed" }
  | { status: "rejected"; findings: string[] };

async function findAsset(assetId: string) {
  const asset = await db.query.mediaAssets.findFirst({
    columns: {
      alt: true,
      height: true,
      id: true,
      language: true,
      organizationId: true,
      ownerId: true,
      palette: true,
      scene: true,
      url: true,
      visibility: true,
      width: true,
    },
    where: { id: assetId },
  });

  const scene = imageSceneSchema.safeParse(asset?.scene);
  return asset && scene.success ? { ...asset, scene: scene.data } : null;
}

type CheckedAsset = NonNullable<Awaited<ReturnType<typeof findAsset>>>;

async function readAsset(assetId: string): Promise<CheckedAsset> {
  const asset = await findAsset(assetId);

  if (!asset) {
    throw new Error(`The picture ${assetId} is gone.`);
  }

  return asset;
}

function getAssetLanguage(asset: CheckedAsset): string {
  return asset.language ?? "en";
}

function getAssetCanvas({ height, width }: Pick<CheckedAsset, "height" | "width">): ImageCanvas {
  return width !== null && width === height ? "square" : "landscape";
}

function usesPicture(assetId: string) {
  return {
    OR: [{ mediaAssetId: assetId }, { optionPictures: { mediaAssetId: assetId } }],
  } satisfies Filter<"steps">;
}

async function findLessonTags(assetId: string): Promise<string[]> {
  const steps = await db
    .selectDistinct({ lessonId: tables.steps.lessonId })
    .from(tables.steps)
    .where(matching.steps(usesPicture(assetId)));

  return steps.map((step) => getLibraryLessonCacheTag(step.lessonId));
}

/** Internal workflow bridge: checks the stored picture, or its `redraw` before it's shown. */
export async function checkImageAsset({
  analytics,
  assetId,
  redraw,
}: {
  analytics?: ImageAnalytics;
  assetId: string;
  redraw?: PictureRedraw;
}): Promise<ImageAssetCheck> {
  const asset = await findAsset(assetId);

  if (!asset) {
    return { status: "missing" };
  }

  const review = await reviewImage({
    alt: asset.alt,
    analytics,
    image: await readStoredFile({ url: redraw?.url ?? asset.url }),
    language: getAssetLanguage(asset),
    scene: redraw?.scene ?? asset.scene,
    serviceTier: CHECK_TIER,
  });

  if (!review.usable) {
    return { findings: review.problems, status: "rejected" };
  }

  if (!redraw) {
    await db
      .update(tables.mediaAssets)
      .set({ checkOwedAt: null })
      .where(eq(tables.mediaAssets.id, assetId));
  }

  return { status: "passed" };
}

export async function planImageAssetAgain({
  analytics,
  assetId,
  findings,
}: {
  analytics?: ImageAnalytics;
  assetId: string;
  findings: string[];
}): Promise<ImageScene> {
  const asset = await readAsset(assetId);

  return planSceneAgain({
    alt: asset.alt,
    analytics,
    findings,
    language: getAssetLanguage(asset),
    scene: asset.scene,
  });
}

/** Throws on a drawing that can't be used, so the step drawing it retries. The redraw is stored, not yet shown. */
export async function redrawImageAsset({
  analytics,
  assetId,
  findings,
  scene,
}: {
  analytics?: ImageAnalytics;
  assetId: string;
  findings: string[];
  scene: ImageScene;
}): Promise<PictureRedraw> {
  const asset = await readAsset(assetId);

  const drawn = await drawImage({
    alt: asset.alt,
    analytics,
    canvas: getAssetCanvas(asset),
    corrections: findings,
    language: getAssetLanguage(asset),
    palette: getImagePalette(asset.palette),
    scene,
  });

  if ("flaw" in drawn) {
    throw new Error(`The redraw of picture ${assetId} can't be used: ${drawn.flaw}`);
  }

  const readers = toPrivateTo(asset);
  const file = await uploadImageFile({ image: drawn.image, readers });

  return {
    ...file,
    provenance: drawn.provenance,
    // The old key names the scene that was planned away, so its request draws its own picture.
    reuseKey: scopeIdentityKey({
      key: `image:replanned:${assetId}`,
      ownerId: getPrivateReaderId(readers),
    }),
    scene,
  };
}

/**
 * Writes the redraw to the picture, and to the screens and questions that show it so they're read
 * again. The row lock makes a concurrent redraw wait for this one to commit, so each deletes the
 * file it replaced. A private picture's old file is deleted once nothing shows it: one moved from a
 * guest stays in the guest's folder, which deleting the account only finds through the picture's url.
 */
export async function replaceImageAsset({
  assetId,
  redraw,
}: {
  assetId: string;
  redraw: PictureRedraw;
}): Promise<void> {
  const lessonTags = await findLessonTags(assetId);
  const now = new Date();

  const replaced = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM media_assets WHERE id = ${assetId}::uuid FOR UPDATE`);

    const current = await tx.query.mediaAssets.findFirst({
      columns: { url: true, visibility: true },
      where: { id: assetId },
    });

    if (!current) {
      return null;
    }

    foundRow(
      await tx
        .update(tables.mediaAssets)
        .set({
          ...toProvenanceData(redraw.provenance),
          checkOwedAt: null,
          height: redraw.height,
          prompt: describeImageScene(redraw.scene),
          reuseKey: redraw.reuseKey,
          scene: redraw.scene,
          url: redraw.url,
          width: redraw.width,
        })
        .where(eq(tables.mediaAssets.id, assetId))
        .returning({ id: tables.mediaAssets.id }),
    );

    await tx
      .update(tables.steps)
      .set({ updatedAt: now })
      .where(matching.steps(usesPicture(assetId)));

    const changed = await tx
      .update(tables.steps)
      .set({ pictureRemovedAt: now })
      .where(matching.steps({ kind: "check", optionPictures: { mediaAssetId: assetId } }))
      .returning({ id: tables.steps.id });

    await tx
      .delete(tables.stepOptionPictures)
      .where(matching.stepOptionPictures({ stepId: { in: changed.map((step) => step.id) } }));

    await tx
      .update(tables.items)
      .set({ updatedAt: now })
      .where(eq(tables.items.mediaAssetId, assetId));

    return current;
  });

  if (!replaced) {
    return;
  }

  revalidateCourseContent([getMediaAssetCacheTag(assetId), ...lessonTags]);

  if (replaced.visibility === "private" && replaced.url !== redraw.url) {
    await discardUnshownFile({ url: replaced.url });
  }
}

/**
 * Retires the questions about the picture rather than deleting them, so answers learners already
 * gave still count. Without the picture they're asked no more.
 */
export async function removeImageAsset({ assetId }: { assetId: string }): Promise<void> {
  const lessonTags = await findLessonTags(assetId);
  logInfo("[images] Picture taken out of use without a redraw that passed its check", { assetId });

  await db.transaction(async (tx) => {
    const removedAt = new Date();

    const asked = await tx.query.items.findMany({
      columns: { id: true },
      where: { mediaAssetId: assetId },
    });

    await lockItems(
      tx,
      asked.map(({ id }) => id),
    );

    await tx
      .update(tables.items)
      .set({ retiredAt: removedAt })
      .where(eq(tables.items.mediaAssetId, assetId));

    await tx
      .update(tables.steps)
      .set({ pictureRemovedAt: removedAt })
      .where(matching.steps({ optionPictures: { mediaAssetId: assetId } }));

    await tx
      .update(tables.steps)
      .set({ mediaAssetId: null, pictureAvailableAt: null, pictureRemovedAt: removedAt })
      .where(eq(tables.steps.mediaAssetId, assetId));

    await tx.delete(tables.mediaAssets).where(eq(tables.mediaAssets.id, assetId));
  });

  revalidateCourseContent([getMediaAssetCacheTag(assetId), ...lessonTags]);
}
