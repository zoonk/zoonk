import "server-only";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../cache/tags";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { getChapterCacheTags } from "../../library/chapters/chapter-cache-tags";
import { planOutlineChapter } from "../../library/curriculum/save-outline-chapter";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { readAsked } from "./_utils/asked";
import { ANSWER_LEVEL } from "./answer-chapter";
import { type AnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";
import { type WrittenAnswer } from "./write-answer";

/**
 * The run holding the answer's token is the only one writing it, so what an earlier run left
 * unfinished is taken over. False when the answer is already whole.
 */
export async function claimAnswer({
  chapterId,
  workflowRunId,
}: {
  chapterId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const count =
    (
      await db
        .update(tables.chapters)
        .set({ outlineRunId: workflowRunId, outlineStatus: "running" })
        .where(matching.chapters({ id: chapterId, outlineStatus: { ne: "completed" } }))
    ).rowCount ?? 0;

  return count > 0;
}

/** The chapter's own words, before its lessons are placed: what its plan is titled by. */
export async function planAnswerChapter({
  analytics,
  course: { chapterId, courseId },
  target,
  workflowRunId,
  written: { answer, provenance },
}: {
  analytics?: ContentAnalytics;
  course: AnswerCourse;
  target: AnswerTarget;
  workflowRunId: string;
  written: WrittenAnswer;
}) {
  const asked = await readAsked(target);

  if (!asked) {
    throw new Error("The problem this answer is for is gone.");
  }

  const { description, objectives, title } = answer;

  await db.transaction(async (tx) => {
    const count =
      (
        await tx
          .update(tables.chapters)
          .set({
            ...toProvenanceData(provenance),
            description,
            normalizedTitle: normalizeString(title),
            objectives,
            title,
          })
          .where(matching.chapters({ id: chapterId, outlineRunId: workflowRunId }))
      ).rowCount ?? 0;

    if (count === 0) {
      throw new Error("Another run is writing this answer.");
    }

    // A course on the company's page keeps the line it shows there.
    if (target.kind !== "academy") {
      foundRow(
        await tx
          .update(tables.courses)
          .set({ description })
          .where(eq(tables.courses.id, courseId))
          .returning({ id: tables.courses.id }),
      );
    }
  });

  const { language, need, ownerId, teamId } = asked;
  const scope = { generalGoal: need.title, language, ownerId, targetLanguage: null, teamId };

  return planOutlineChapter({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapter: answer,
    courseId,
    goalSkills: [],
    level: ANSWER_LEVEL,
    position: 0,
    provenance,
    scope,
    workflowRunId,
  });
}

/** A run another took over from settles nothing: the course is the other's to finish. */
export async function finishAnswerCourse({
  course: { chapterId, courseId },
  status,
  workflowRunId,
}: {
  course: AnswerCourse;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const held = { id: chapterId, outlineRunId: workflowRunId } satisfies Filter<"chapters">;

    // The chapter's own save may have completed it already.
    await tx
      .update(tables.chapters)
      .set({ outlineStatus: status })
      .where(matching.chapters({ ...held, outlineStatus: "running" }));

    if ((await tx.$count(tables.chapters, matching.chapters(held))) > 0) {
      foundRow(
        await tx
          .update(tables.courses)
          .set({ outlineStatus: status })
          .where(eq(tables.courses.id, courseId))
          .returning({ id: tables.courses.id }),
      );
    }
  });

  revalidateCourseContent([
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    ...(await getChapterCacheTags(chapterId)),
  ]);
}
