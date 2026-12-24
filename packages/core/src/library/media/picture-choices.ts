import "server-only";
import { letters, readPictureChoices } from "@zoonk/ai/tasks/images/image-choice";
import { and, found, prisma, queryRows, sql } from "@zoonk/db";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import sharp from "sharp";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { readStoredFile } from "../../files/read-stored-file";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type ImageAnalytics } from "./_utils/draw-library-image";

type Link = { optionId: string; mediaAssetId: string };

export async function checkPictureChoices({
  analytics,
  stepId,
  links,
}: {
  analytics?: ImageAnalytics;
  stepId: string;
  links: Link[];
}) {
  const step = await prisma.orm.public.Step.where({ id: stepId })
    .select("content", "kind", "pictureRemovedAt")
    .include("optionPictures")
    .first();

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

  const assets = await prisma.orm.public.MediaAsset.where((row) =>
    and(row.checkOwedAt.isNull(), row.id.in([...byId.values()]), row.kind.eq("image")),
  )
    .select("id", "url")
    .all();

  const shuffled = seededShuffle(options, stepId);

  const pictures = shuffled.flatMap(({ id, picture }) => {
    const asset = assets.find((item) => item.id === byId.get(id));
    return asset && picture ? [{ mediaAssetId: asset.id, optionId: id, url: asset.url }] : [];
  });

  if (pictures.length !== options.length || assets.length !== options.length) {
    return null;
  }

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

  const { data } = await readPictureChoices({
    analytics,
    images,
    question: [context, question].filter(Boolean).join("\n"),
  });

  return data.feature.trim() &&
    data.pick === letters[shuffled.findIndex((option) => option.isCorrect)]
    ? { content: step.content, pictures }
    : null;
}

export async function releasePictureChoices({
  stepId,
  review,
}: {
  stepId: string;
  review: Awaited<ReturnType<typeof checkPictureChoices>>;
}) {
  const step = await prisma.transaction(async (tx) => {
    await queryRows(
      sql`SELECT id FROM library_steps WHERE id = ${stepId}::uuid FOR UPDATE`,
      {},
      tx,
    );

    const current = await tx.orm.public.Step.where({ id: stepId })
      .select("content", "kind", "lessonId", "pictureRemovedAt")
      .first();

    if (!current || current.kind !== "check" || current.pictureRemovedAt) {
      return null;
    }

    const pictures = review?.pictures ?? [];

    const assets =
      review &&
      (await queryRows(
        sql`SELECT id,url FROM media_assets WHERE id = ANY(${pictures.map((picture) => picture.mediaAssetId)}::uuid[]) AND check_owed_at IS NULL FOR SHARE`,
        { id: "pg/text@1", url: "pg/text@1" },
        tx,
      ));

    const passed = Boolean(
      assets &&
      JSON.stringify(current.content) === JSON.stringify(review?.content) &&
      pictures.every((picture) =>
        assets.some((asset) => asset.id === picture.mediaAssetId && asset.url === picture.url),
      ),
    );

    await tx.orm.public.StepOptionPicture.where({ stepId }).deleteAndCount();

    if (passed) {
      await tx.orm.public.StepOptionPicture.createAndCount(
        pictures.map(({ mediaAssetId, optionId }) => ({ mediaAssetId, optionId, stepId })),
      );
    } else {
      await found(
        tx.orm.public.Step.where({ id: stepId }).updateAll({ pictureRemovedAt: new Date() }),
      );
    }

    return { lessonId: current.lessonId, passed };
  });

  if (step) {
    revalidateCourseContent([getLibraryLessonCacheTag(step.lessonId)]);
  }

  return Boolean(step?.passed);
}
