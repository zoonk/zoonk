import "server-only";
import { type CourseIconParams, generateCourseIcon } from "@zoonk/ai/tasks/courses/course-icon";
import { type Course, db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag } from "../../cache/tags";
import { listExamPageSubjects } from "../../exams/page/exam-page-subjects";
import { uploadOptimizedImage } from "../../images/upload-optimized-image";
import { type LibraryProvenance } from "../_utils/library-rows";
import { isBlank } from "../media/_utils/draw-image";
import { hasLegacyIcon } from "./legacy-details";

type IconAnalytics = CourseIconParams["analytics"];

type DrawnIcon = { image: Uint8Array; provenance: LibraryProvenance };

function toIconProvenanceData(provenance: LibraryProvenance) {
  return {
    iconGeneratedAt: new Date(provenance.generatedAt),
    iconModel: provenance.model,
    iconPromptVersion: provenance.promptVersion,
    iconRunId: provenance.runId,
  };
}

function needsIcon(course: Course): boolean {
  return !course.imageUrl || hasLegacyIcon(course);
}

/**
 * An exam's art is drawn from what it tests. Given its name, the model draws the logo of who holds
 * it, and the page would pass for the official one.
 */
async function getIconTopic(course: Course) {
  if (course.format !== "exam") {
    return { description: course.description, title: course.title };
  }

  const subjects = await listExamPageSubjects(course.id);
  return { title: [...new Set(subjects.map(({ subject }) => subject.name))].join(", ") };
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function drawCourseIcon({
  analytics,
  courseId,
}: {
  analytics?: IconAnalytics;
  courseId: string;
}): Promise<DrawnIcon | null> {
  const course = await db.query.courses.findFirst({ where: { id: courseId } });

  if (!course || !needsIcon(course) || course.visibility !== "public" || course.targetLanguage) {
    return null;
  }

  const { data, provenance } = await generateCourseIcon({
    analytics,
    language: course.language,
    ...(await getIconTopic(course)),
  });

  const image = data.image.uint8Array;

  if (await isBlank(image)) {
    throw new Error(`The icon of course ${courseId} is a blank frame`);
  }

  return { image, provenance };
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function saveCourseIcon({
  courseId,
  icon,
}: {
  courseId: string;
  icon: DrawnIcon | null;
}): Promise<string | null> {
  const course = await db.query.courses.findFirst({ where: { id: courseId } });

  if (!course || !needsIcon(course) || !icon) {
    return course?.imageUrl ?? null;
  }

  const url = await uploadOptimizedImage({
    fileName: `library/courses/${course.slug}.webp`,
    image: icon.image,
  });

  await db
    .update(tables.courses)
    .set({ imageUrl: url, ...toIconProvenanceData(icon.provenance) })
    .where(
      matching.courses({
        id: courseId,
        imageUrl: course.imageUrl === null ? { isNull: true } : course.imageUrl,
      }),
    );

  revalidateCourseContent([getCourseCacheTag(courseId), COURSE_LIST_CACHE_TAG]);

  return url;
}
