import "server-only";
import { drawBrandCoursePicture } from "@zoonk/ai/tasks/brands/brand-course-picture";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { optimizeImage } from "../../images/optimize-image";
import { uploadImage } from "../../images/upload-image";
import { sitePageTags } from "../sites/get-site";
import { type SavedCourse } from "./save-academy";

const CHANNEL = /[\da-f]{2}/giu;
const HEX = 16;
const WHITE = 255;
/** How much of the company's color is left on the backdrop, so any object stands out on it. */
const TINT = 0.22;
/** Neutral paper, for a company whose color nobody found. */
const NO_COLOR = "#ece9e4";

/** The company's own color, made light. */
function toBackdrop(color: string | null): string {
  const channels = color?.match(CHANNEL) ?? [];

  return channels.length === 3
    ? `#${channels
        .map((channel) => Math.round(WHITE - (WHITE - Number.parseInt(channel, HEX)) * TINT))
        .map((channel) => channel.toString(HEX).padStart(2, "0"))
        .join("")}`
    : NO_COLOR;
}

/** Internal workflow bridge. Every language of the course shows this one picture. */
export async function drawCoursePicture({
  course: { courseId, picture },
  runId,
}: {
  course: SavedCourse;
  runId: string;
}): Promise<void> {
  const course = await db.query.courses.findFirst({
    where: { id: courseId },
    with: { organization: { columns: {}, with: { brandSite: { columns: { color: true } } } } },
  });

  if (!course?.organizationId || course.imageUrl) {
    return;
  }

  const { data } = await drawBrandCoursePicture({
    analytics: { traceId: runId },
    color: toBackdrop(course.organization?.brandSite?.color ?? null),
    subject: picture,
  });

  const optimized = await optimizeImage({ image: data.image.uint8Array });

  if (optimized.error) {
    throw optimized.error;
  }

  const upload = await uploadImage({
    fileName: `companies/courses/${course.slug}.webp`,
    image: optimized.data,
  });

  if (upload.error) {
    throw upload.error;
  }

  await db
    .update(tables.courses)
    .set({ imageUrl: upload.data })
    .where(matching.courses({ id: courseId, imageUrl: { isNull: true } }));

  revalidateCourseContent(sitePageTags(course.organizationId));
}
