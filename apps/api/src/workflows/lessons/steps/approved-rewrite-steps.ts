import { listRewritesToStart } from "@zoonk/core/brands/billing/hold-approved-rewrite";
import {
  type ApprovedRewrites,
  type EarlierLesson,
  loadApprovedRewrites,
  openLessonRewrite,
  restoreEarlierLesson,
} from "@zoonk/core/brands/changes/approved-rewrites";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";

export async function listRewritesToStartStep(): Promise<string[]> {
  "use step";
  return listRewritesToStart();
}

export async function loadApprovedRewritesStep(batchId: string): Promise<ApprovedRewrites | null> {
  "use step";
  return loadApprovedRewrites(batchId);
}

export async function openLessonRewriteStep(
  input: Parameters<typeof openLessonRewrite>[0],
): Promise<CourseContentWrite<EarlierLesson | null>> {
  "use step";
  return collectCourseContentTags(() => openLessonRewrite(input));
}

export async function restoreEarlierLessonStep(
  input: Parameters<typeof restoreEarlierLesson>[0],
): Promise<CourseContentWrite<boolean>> {
  "use step";
  return collectCourseContentTags(() => restoreEarlierLesson(input));
}
