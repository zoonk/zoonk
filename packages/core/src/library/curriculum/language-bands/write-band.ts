import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { findTeachingChapters } from "@zoonk/ai/tasks/curriculum/teaching-chapters";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import { MIN_LEVEL_CHAPTERS } from "../../courses/course-levels";
import { toContentAnalytics } from "../../generation/content-analytics";
import { type OutlineProvenance, pickChapters, toOutlineParams } from "../band-outline";
import { type OutlineChapter } from "../save-outline-chapter";
import { type BandRewrite } from "./band-inputs";

type Written = { chapters: OutlineChapter[]; provenance: OutlineProvenance };

/**
 * One call for the whole band. A draft too short, or with a chapter that closes without its scene,
 * throws for another: it would leave the course worse, and the band would still count as old.
 */
export async function writeBand({
  rewrite: { courseId, plan, scope },
  workflowRunId,
}: {
  rewrite: BandRewrite;
  workflowRunId: string;
}): Promise<Written> {
  const { data, provenance } = await generateCourseOutline({
    ...toOutlineParams({ plan, scope, workflowRunId }),
    serviceTier: chooseServiceTier({ wait: "later" }),
  });

  const chapters = pickChapters({ outline: data, plan });

  if (
    chapters.length < MIN_LEVEL_CHAPTERS ||
    chapters.some((chapter) => !chapter.lessons.some((lesson) => lesson.scene))
  ) {
    throw new UnusableOutputError(`The ${plan.level} outline of course ${courseId} is incomplete.`);
  }

  return { chapters, provenance };
}

/** The new chapter that teaches what each old one did, by its place in the band; null for none. */
export async function matchOldChapters({
  chapters,
  rewrite: { level, plan, scope, subjects },
  workflowRunId,
}: {
  chapters: readonly OutlineChapter[];
  rewrite: BandRewrite;
  workflowRunId: string;
}): Promise<Record<string, number | null>> {
  if (subjects.length === 0) {
    return {};
  }

  const { data } = await findTeachingChapters({
    analytics: toContentAnalytics({ scope, workflowRunId }),
    chapters: chapters.map(({ lessons, title }) => ({
      lessons: lessons.map((lesson) => lesson.title),
      title,
    })),
    courseTitle: plan.courseTitle,
    language: scope.language,
    level,
    serviceTier: chooseServiceTier({ wait: "later" }),
    skills: subjects,
  });

  return Object.fromEntries(
    data.map(({ chapter, key }) => [key, chapter === null ? null : chapter - 1]),
  );
}
