import "server-only";
import { letters, readPictureChoices } from "@zoonk/ai/tasks/images/image-choice";
import { prisma } from "@zoonk/db";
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
  const step = await prisma.step.findUnique({
    select: { content: true, kind: true, optionPictures: true, pictureRemovedAt: true },
    where: { id: stepId },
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

  const assets = await prisma.mediaAsset.findMany({
    select: { id: true, url: true },
    where: { checkOwedAt: null, id: { in: [...byId.values()] }, kind: "image" },
  });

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
  const step = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM library_steps WHERE id = ${stepId}::uuid FOR UPDATE`;

    const current = await tx.step.findUnique({
      select: { content: true, kind: true, lessonId: true, pictureRemovedAt: true },
      where: { id: stepId },
    });

    if (!current || current.kind !== "check" || current.pictureRemovedAt) {
      return null;
    }

    const pictures = review?.pictures ?? [];

    const assets =
      review &&
      (await tx.$queryRaw<
        { id: string; url: string }[]
      >`SELECT id,url FROM media_assets WHERE id = ANY(${pictures.map((picture) => picture.mediaAssetId)}::uuid[]) AND check_owed_at IS NULL FOR SHARE`);

    const passed = Boolean(
      assets &&
      JSON.stringify(current.content) === JSON.stringify(review?.content) &&
      pictures.every((picture) =>
        assets.some((asset) => asset.id === picture.mediaAssetId && asset.url === picture.url),
      ),
    );

    await tx.stepOptionPicture.deleteMany({ where: { stepId } });

    if (passed) {
      await tx.stepOptionPicture.createMany({
        data: pictures.map(({ mediaAssetId, optionId }) => ({ mediaAssetId, optionId, stepId })),
      });
    } else {
      await tx.step.update({ data: { pictureRemovedAt: new Date() }, where: { id: stepId } });
    }

    return { lessonId: current.lessonId, passed };
  });

  if (step) {
    revalidateCourseContent([getLibraryLessonCacheTag(step.lessonId)]);
  }

  return Boolean(step?.passed);
}
