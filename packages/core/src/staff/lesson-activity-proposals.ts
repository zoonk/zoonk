import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { inWaves } from "@zoonk/utils/waves";
import { z } from "zod";
import { MAX_BATCH_FIXES } from "../content-fixes/batches";
import {
  type LessonActivitiesDraft,
  type LessonDraftKind,
  readLessonActivitiesSource,
} from "../library/lessons/add-lesson-activities";
import { readJob } from "./_utils/lesson-activity-job";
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

const TIP_BATCH_REASON =
  "Rewrites older grammar tips as steps with examples so learners can read and use each rule as they practice.";

/** Reads a few lessons at once, so a page's checks share the database pool with learners. */
const KEYS_AT_ONCE = 8;

async function readCurrentKeys({
  kind,
  lessonIds,
}: {
  kind: LessonDraftKind;
  lessonIds: readonly string[];
}) {
  const read = await inWaves(
    lessonIds,
    KEYS_AT_ONCE,
    async (id) => [id, await readLessonActivitiesSource(id, kind)] as const,
  );

  return new Map<string, string | null>(read);
}

type Proposal = {
  stale: string[];
  page: number;
  pages: number;
  proposal: { fixes: ReturnType<typeof toFix>[]; reason: string };
};

function toChanges(lesson: Extract<LessonActivitiesDraft, { status: "drafted" }>) {
  if ("setStep" in lesson) {
    const { content, id } = lesson.setStep;
    return [{ id, model: "Step", set: { content } }];
  }

  return [
    ...(lesson.setPlan ? [{ id: lesson.lessonId, model: "Lesson", setPlan: lesson.setPlan }] : []),
    { id: lesson.lessonId, model: "Lesson", setScreens: lesson.setScreens },
  ];
}

function toFix(lesson: Extract<LessonActivitiesDraft, { status: "drafted" }>) {
  return { changes: toChanges(lesson), reason: lesson.reason };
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

      const items = await db.query.staffJobItems.findMany({
        columns: { source: true, targetId: true },
        limit: MAX_BATCH_FIXES,
        offset: (page - 1) * MAX_BATCH_FIXES,
        orderBy: { position: "asc" },
        where: { jobId, source: { isNotNull: true }, status: "drafted" },
      });

      const sources = items.flatMap(({ source, targetId }) =>
        source ? [{ base: source, lessonId: targetId }] : [],
      );

      const drafts =
        sources.length > 0
          ? await db.query.lessonActivityDrafts.findMany({
              columns: { base: true, draft: true, lessonId: true },
              where: { OR: sources },
            })
          : [];

      const byLesson = new Map(drafts.map((draft) => [draft.lessonId, draft.draft]));

      const current = await readCurrentKeys({
        kind: job.kind,
        lessonIds: items.map(({ targetId }) => targetId),
      });

      // A draft whose lesson changed since, such as a plan correction approved meanwhile, would
      // propose undoing it, so it's left out and named.
      const stale = items.flatMap(({ source, targetId }) =>
        current.get(targetId) === source ? [] : [targetId],
      );

      const fixes = items.flatMap(({ targetId }) => {
        const draft = byLesson.get(targetId);
        return isDrafted(draft) && !stale.includes(targetId) ? [toFix(draft)] : [];
      });

      return {
        data: {
          page,
          pages: job.proposals,
          proposal: { fixes, reason: job.kind === "tip" ? TIP_BATCH_REASON : BATCH_REASON },
          stale,
        },
        rows: fixes.length,
      };
    },
    schema: pageSchema,
  });
}
