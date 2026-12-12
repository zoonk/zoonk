import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { writeCourseDetails } from "@zoonk/core/library/courses/course-details";
import { drawCourseIcon, saveCourseIcon } from "@zoonk/core/library/courses/course-icon";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";

type CourseDetailsContext = {
  analytics?: ContentAnalytics;
  courseId: string;
  workflowRunId: string;
};

function toSharedAnalytics({ analytics, workflowRunId }: CourseDetailsContext) {
  return toContentAnalytics({ analytics, scope: { ownerId: null }, workflowRunId });
}

export async function writeCourseDetailsStep(
  context: CourseDetailsContext,
): Promise<CourseContentWrite<"skipped" | "written">> {
  "use step";

  return collectCourseContentTags(() =>
    writeCourseDetails({ analytics: toSharedAnalytics(context), courseId: context.courseId }),
  );
}

export async function drawCourseIconStep(context: CourseDetailsContext) {
  "use step";
  return drawCourseIcon({ analytics: toSharedAnalytics(context), courseId: context.courseId });
}

export async function saveCourseIconStep(
  context: CourseDetailsContext,
  icon: Awaited<ReturnType<typeof drawCourseIcon>>,
): Promise<CourseContentWrite<string | null>> {
  "use step";

  return collectCourseContentTags(() => saveCourseIcon({ courseId: context.courseId, icon }));
}
