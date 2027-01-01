import "server-only";
import { letters, readPictureChoices } from "@zoonk/ai/tasks/images/image-choice";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import sharp from "sharp";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { readStoredFile } from "../../files/read-stored-file";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type ImageAnalytics } from "./_utils/draw-library-image";

type Link = { optionId: string; mediaAssetId: string };

/** Whether somebody who sees only the pictures, in this order, finds the right one. One model call. */
export async function isPickedByPictures({
  analytics,
  pictures,
  question,
}: {
  analytics?: ImageAnalytics;
  pictures: readonly { isRight: boolean; url: string }[];
  question: string;
}): Promise<boolean> {
  const images = await Promise.all(
    pictures.map(async ({ url }) => {
      const file = await readStoredFile({ url });

      const data = await sharp(file.data)
        .resize({ width: 320, withoutEnlargement: true })
        .png()
        .toBuffer();

      return { data, mediaType: "image/png" };
    }),
  );

  const { data } = await readPictureChoices({ analytics, images, question });
  const right = letters[pictures.findIndex(({ isRight }) => isRight)];
  return data.feature.trim() !== "" && data.pick === right;
}

export async function checkPictureChoices({
  analytics,
  stepId,
  links,
}: {
  analytics?: ImageAnalytics;
  stepId: string;
  links: Link[];
}) {
  const step = await db.query.steps.findFirst({
    columns: { content: true, kind: true, pictureRemovedAt: true },
    where: { id: stepId },
    with: { optionPictures: true },
  });

  if (!step || step.kind !== "check" || step.pictureRemovedAt) {
    return null;
  }

  const check = safeParseStepContent("check", step.content);

  if (!check.success) {
    return null;
  }

  const { context, question, options } = check.data;

  const byId = new Map(
    [...step.optionPictures, ...links].map((link) => [link.optionId, link.mediaAssetId]),
  );

  const assets = await db.query.mediaAssets.findMany({
    columns: { id: true, url: true },
    where: { checkOwedAt: { isNull: true }, id: { in: [...byId.values()] }, kind: "image" },
  });

  const shuffled = seededShuffle(options, stepId);

  const pictures = shuffled.flatMap(({ id, picture }) => {
    const asset = assets.find((item) => item.id === byId.get(id));
    return asset && picture ? [{ mediaAssetId: asset.id, optionId: id, url: asset.url }] : [];
  });

  if (pictures.length !== options.length || assets.length !== options.length) {
    return null;
  }

  const isRight = await isPickedByPictures({
    analytics,
    pictures: pictures.map(({ optionId, url }) => ({
      isRight: shuffled.some(({ id, isCorrect }) => id === optionId && isCorrect),
      url,
    })),
    question: [context, question].filter(Boolean).join("\n"),
  });

  return isRight ? { content: step.content, pictures } : null;
}

export async function releasePictureChoices({
  stepId,
  review,
}: {
  stepId: string;
  review: Awaited<ReturnType<typeof checkPictureChoices>>;
}) {
  const step = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM library_steps WHERE id = ${stepId}::uuid FOR UPDATE`);

    const current = await tx.query.steps.findFirst({
      columns: { content: true, kind: true, lessonId: true, pictureRemovedAt: true },
      where: { id: stepId },
    });

    if (!current || current.kind !== "check" || current.pictureRemovedAt) {
      return null;
    }

    const pictures = review?.pictures ?? [];

    const found =
      review &&
      (await tx.execute<{ id: string; url: string }>(
        sql`SELECT id,url FROM media_assets WHERE id = ANY(${sql.param(pictures.map((picture) => picture.mediaAssetId))}::uuid[]) AND check_owed_at IS NULL FOR SHARE`,
      ));

    const assets = found?.rows;

    const passed = Boolean(
      assets &&
      JSON.stringify(current.content) === JSON.stringify(review?.content) &&
      pictures.every((picture) =>
        assets.some((asset) => asset.id === picture.mediaAssetId && asset.url === picture.url),
      ),
    );

    await tx.delete(tables.stepOptionPictures).where(eq(tables.stepOptionPictures.stepId, stepId));

    if (passed) {
      if (pictures.length > 0) {
        await tx
          .insert(tables.stepOptionPictures)
          .values(
            pictures.map(({ mediaAssetId, optionId }) => ({ mediaAssetId, optionId, stepId })),
          );
      }
    } else {
      foundRow(
        await tx
          .update(tables.steps)
          .set({ pictureRemovedAt: new Date() })
          .where(eq(tables.steps.id, stepId))
          .returning({ id: tables.steps.id }),
      );
    }

    return { lessonId: current.lessonId, passed };
  });

  if (step) {
    revalidateCourseContent([getLibraryLessonCacheTag(step.lessonId)]);
  }

  return Boolean(step?.passed);
}
