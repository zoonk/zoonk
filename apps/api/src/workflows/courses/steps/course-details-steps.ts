import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  listCoursesWithoutSearchText,
  writeCourseDetails,
} from "@zoonk/core/library/courses/course-details";
import { drawCourseIcon, saveCourseIcon } from "@zoonk/core/library/courses/course-icon";
import { getCourseReaders } from "@zoonk/core/library/courses/course-readers";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";

type CourseDetailsContext = {
  analytics?: ContentAnalytics;
  courseId: string;
  workflowRunId: string;
};

async function toCourseAnalytics({ analytics, courseId, workflowRunId }: CourseDetailsContext) {
  return toContentAnalytics({ analytics, scope: await getCourseReaders(courseId), workflowRunId });
}

export async function writeCourseDetailsStep(
  context: CourseDetailsContext,
): Promise<CourseContentWrite<"skipped" | "written">> {
  "use step";

  const analytics = await toCourseAnalytics(context);

  return collectCourseContentTags(() =>
    writeCourseDetails({ analytics, courseId: context.courseId }),
  );
}

export async function drawCourseIconStep(context: CourseDetailsContext) {
  "use step";

  return drawCourseIcon({
    analytics: await toCourseAnalytics(context),
    courseId: context.courseId,
  });
}

export async function saveCourseIconStep(
  context: CourseDetailsContext,
  icon: Awaited<ReturnType<typeof drawCourseIcon>>,
): Promise<CourseContentWrite<string | null>> {
  "use step";

  return collectCourseContentTags(() => saveCourseIcon({ courseId: context.courseId, icon }));
}

export async function listCoursesWithoutSearchTextStep(): Promise<string[]> {
  "use step";

  return listCoursesWithoutSearchText();
}
