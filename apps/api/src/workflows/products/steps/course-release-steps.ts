import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { compareReleaseLessons } from "@zoonk/ai/tasks/products/compare-release-lessons";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { type GoalSkillRef } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type OutlineChapter } from "@zoonk/core/library/curriculum/save-outline-chapter";
import {
  type CourseReleaseState,
  loadCourseRelease,
  refreshReleasePages,
} from "@zoonk/core/library/products/course-release";
import {
  type ReleaseComparisonInput,
  type ReleaseComparisonResult,
  type WhatsNew,
  advanceCourseRelease,
  loadReleaseComparison,
  recordUncomparableRelease,
} from "@zoonk/core/library/products/release-advance";
import {
  findWhatsNewChapter,
  loadWhatsNewOutline,
  offerWhatsNew,
  saveWhatsNewChapter,
  saveWhatsNewSkills,
} from "@zoonk/core/library/products/release-offers";
import { UnusableOutputError } from "../../_shared/unusable-output";

type Behind = Extract<CourseReleaseState, { status: "behind" }>;

/** System work no learner waits on. */
const SERVICE_TIER = chooseServiceTier({ wait: "later" });

function toAnalytics(workflowRunId: string) {
  return { contentScope: "shared" as const, traceId: workflowRunId };
}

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

/** One model call over the notes `loadReleaseComparisonStep` found. */
export async function compareReleaseStep({
  input,
  workflowRunId,
}: {
  input: ReleaseComparisonInput;
  workflowRunId: string;
}): Promise<ReleaseComparisonResult> {
  "use step";

  const { data, provenance } = await compareReleaseLessons({
    analytics: toAnalytics(workflowRunId),
    from: input.from,
    language: input.language,
    lessons: input.lessons,
    product: input.product,
    releaseNotes: input.page.text,
    serviceTier: SERVICE_TIER,
    to: input.to,
  });

  const changed = new Set(data.changed.map(({ lesson }) => lesson - 1));

  return {
    keptLessonIds: input.lessons.filter((_, index) => !changed.has(index)).map(({ id }) => id),
    page: { contentHash: input.page.contentHash, sourceId: input.page.sourceId },
    provenance,
    release: input.to,
    whatsNew: data.whatsNew,
  };
}

export async function recordUncomparableReleaseStep(
  input: Parameters<typeof recordUncomparableRelease>[0],
): Promise<void> {
  "use step";
  await recordUncomparableRelease(input);
}

/** Returns the flags of the lessons to rewrite, or null when the course moved meanwhile. */
export async function advanceCourseReleaseStep(input: {
  comparison: ReleaseComparisonResult | null;
  courseId: string;
  state: Behind;
}): Promise<string[] | null> {
  "use step";

  return advanceCourseRelease({ ...input, ...input.state });
}

export async function saveWhatsNewSkillsStep(
  input: Parameters<typeof saveWhatsNewSkills>[0],
): Promise<GoalSkillRef[]> {
  "use step";

  return saveWhatsNewSkills(input);
}

/** Code keeps the one chapter, under the title and skills the comparison gave it. */
export async function outlineWhatsNewChapterStep({
  courseId,
  skills,
  whatsNew,
  workflowRunId,
}: {
  courseId: string;
  skills: GoalSkillRef[];
  whatsNew: WhatsNew;
  workflowRunId: string;
}) {
  "use step";

  const course = await loadWhatsNewOutline(courseId);

  const { data, provenance } = await generateCourseOutline({
    analytics: toAnalytics(workflowRunId),
    country: course.country,
    courseTitle: course.courseTitle,
    language: course.language,
    level: whatsNew.level,
    otherLevelChapters: course.chapterTitles,
    practitioner: course.audience === "practitioner",
    requiredSkills: skills,
    serviceTier: SERVICE_TIER,
    whatsNew: whatsNew.title,
  });

  const [chapter] = data.chapters;

  if (!chapter || chapter.lessons.length === 0) {
    throw new UnusableOutputError(
      `The outline for course ${courseId} has no "What's new" chapter.`,
    );
  }

  return {
    chapter: { ...chapter, skillKeys: skills.map((skill) => skill.key), title: whatsNew.title },
    provenance,
  };
}

export async function saveWhatsNewChapterStep(
  input: Parameters<typeof saveWhatsNewChapter>[0] & { chapter: OutlineChapter },
): Promise<CourseContentWrite<{ lessonIds: string[] }>> {
  "use step";

  return collectCourseContentTags(() => saveWhatsNewChapter(input));
}

export async function findWhatsNewChapterStep(
  input: Parameters<typeof findWhatsNewChapter>[0],
): Promise<Awaited<ReturnType<typeof findWhatsNewChapter>>> {
  "use step";
  return findWhatsNewChapter(input);
}

export async function offerWhatsNewStep(
  input: Parameters<typeof offerWhatsNew>[0],
): Promise<string | null> {
  "use step";
  return offerWhatsNew(input);
}
