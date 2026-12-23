import { proposeCourseRelease } from "@zoonk/core/brands/changes/propose-lesson-rewrites";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { type GoalSkillRef } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type OutlineChapter } from "@zoonk/core/library/curriculum/save-outline-chapter";
import { outlineWhatsNewChapter } from "@zoonk/core/library/curriculum/write-course-outline";
import { compareRelease } from "@zoonk/core/library/products/compare-release";
import {
  type CourseReleaseState,
  loadCourseRelease,
  refreshReleasePages,
} from "@zoonk/core/library/products/course-release";
import {
  advanceCourseRelease,
  loadReleaseComparison,
  recordUncomparableRelease,
} from "@zoonk/core/library/products/release-advance";
import { type ReleaseComparisonResult } from "@zoonk/core/library/products/release-comparison";
import {
  findWhatsNewChapter,
  saveWhatsNewChapter,
  saveWhatsNewSkills,
} from "@zoonk/core/library/products/whats-new-chapter";

type Behind = Extract<CourseReleaseState, { status: "behind" }>;

export async function loadCourseReleaseStep(courseId: string): Promise<CourseReleaseState> {
  "use step";
  return loadCourseRelease({ courseId });
}

export async function refreshReleasePagesStep(sourceIds: string[]): Promise<void> {
  "use step";
  await refreshReleasePages(sourceIds);
}

export async function loadReleaseComparisonStep({
  courseId,
  state,
}: {
  courseId: string;
  state: Behind;
}): Promise<Awaited<ReturnType<typeof loadReleaseComparison>>> {
  "use step";
  return loadReleaseComparison({ courseId, ...state });
}

export async function compareReleaseStep(input: Parameters<typeof compareRelease>[0]) {
  "use step";
  return compareRelease(input);
}

export async function recordUncomparableReleaseStep(
  input: Parameters<typeof recordUncomparableRelease>[0],
): Promise<void> {
  "use step";
  await recordUncomparableRelease(input);
}

export async function proposeCourseReleaseStep(input: Parameters<typeof proposeCourseRelease>[0]) {
  "use step";
  return proposeCourseRelease(input);
}

/** Returns the flags of the lessons to rewrite, or null when the course moved meanwhile. */
export async function advanceCourseReleaseStep(input: {
  comparison: ReleaseComparisonResult | null;
  courseId: string;
  state: { fromReleaseId: string | null; toReleaseId: string };
}): Promise<CourseContentWrite<string[] | null>> {
  "use step";

  return collectCourseContentTags(() => advanceCourseRelease({ ...input, ...input.state }));
}

export async function saveWhatsNewSkillsStep(
  input: Parameters<typeof saveWhatsNewSkills>[0],
): Promise<GoalSkillRef[]> {
  "use step";

  return saveWhatsNewSkills(input);
}

export async function outlineWhatsNewChapterStep(
  input: Parameters<typeof outlineWhatsNewChapter>[0],
) {
  "use step";
  return outlineWhatsNewChapter(input);
}

export async function saveWhatsNewChapterStep(
  input: Parameters<typeof saveWhatsNewChapter>[0] & { chapter: OutlineChapter },
): Promise<CourseContentWrite<{ lessonIds: string[] }>> {
  "use step";

  return collectCourseContentTags(() => saveWhatsNewChapter(input));
}

export async function findWhatsNewChapterStep(
  input: Parameters<typeof findWhatsNewChapter>[0],
): Promise<boolean> {
  "use step";
  return findWhatsNewChapter(input);
}
