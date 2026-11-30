import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonActivitiesDraft } from "../library/lessons/add-lesson-activities";
import { readJob } from "./_utils/lesson-activity-job";
import { MAX_BATCH_FIXES } from "./content-fixes/batches";
import { LESSONS_PER_DAY } from "./lesson-activities";
import { staffRead } from "./read";

const pageSchema = z.strictObject({
  jobId: uuidSchema(),
  page: z
    .int()
    .min(1)
    .max(Math.ceil(LESSONS_PER_DAY / MAX_BATCH_FIXES)),
});

const BATCH_REASON =
  "Lets learners do each lesson's skill in the activity built for it, as lessons written since activities became common do.";

type Proposal = {
  page: number;
  pages: number;
  proposal: { fixes: ReturnType<typeof toFix>[]; reason: string };
};

function toFix(lesson: Extract<LessonActivitiesDraft, { status: "drafted" }>) {
  return {
    changes: [
      ...(lesson.setPlan
        ? [{ id: lesson.lessonId, model: "Lesson", setPlan: lesson.setPlan }]
        : []),
      { id: lesson.lessonId, model: "Lesson", setScreens: lesson.setScreens },
    ],
    reason: lesson.reason,
  };
}

function isDrafted(
  stored: unknown,
): stored is Extract<LessonActivitiesDraft, { status: "drafted" }> {
  return (
    typeof stored === "object" &&
    stored !== null &&
    "status" in stored &&
    stored.status === "drafted"
  );
}

/**
 * One file of an ended job's drafts, in the order the staff person listed the lessons: a batch
 * `staff fixes propose` takes as it is.
 */
export function readLessonActivitiesProposal(input: unknown) {
  return staffRead<Proposal, z.infer<typeof pageSchema>>({
    call: { verb: "lesson-activities" },
    input,
    run: async ({ jobId, page }) => {
      const job = await readJob(jobId);

      if (!job?.endedAt) {
        return { message: "No ended drafting job with that id.", rows: 0, status: "notFound" };
      }

      const items = await prisma.lessonActivityJobItem.findMany({
        orderBy: { position: "asc" },
        select: { base: true, lessonId: true },
        skip: (page - 1) * MAX_BATCH_FIXES,
        take: MAX_BATCH_FIXES,
        where: { base: { not: null }, jobId, status: "drafted" },
      });

      const drafts = await prisma.lessonActivityDraft.findMany({
        select: { base: true, draft: true, lessonId: true },
        where: { OR: items.flatMap(({ base, lessonId }) => (base ? [{ base, lessonId }] : [])) },
      });

      const byLesson = new Map(drafts.map((draft) => [draft.lessonId, draft.draft]));

      const fixes = items.flatMap(({ lessonId }) => {
        const draft = byLesson.get(lessonId);
        return isDrafted(draft) ? [toFix(draft)] : [];
      });

      return {
        data: { page, pages: job.proposals, proposal: { fixes, reason: BATCH_REASON } },
        rows: fixes.length,
      };
    },
    schema: pageSchema,
  });
}
