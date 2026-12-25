import "server-only";
import {
  type Filter,
  type StudySessionBlock,
  db,
  foundRow,
  jsonAt,
  matching,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { NOT_A_CAPSULE } from "../../lesson-player/_utils/lesson-runs";
import { readGoalOrganizationId } from "../../lesson-player/_utils/resumable-run";
import {
  finishLessonChapters,
  readFinishedChapter,
  toFinishedChapterIds,
} from "../../mind-maps/finished-chapters";
import { mergeLearningEventContentIds } from "../../stats/record-learning-event";
import { readBlockPayload } from "../block-payload";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { completeLessonPlanItems, scheduleLessonCanDos } from "./plan-items";
import { trackBlockCompleted } from "./session-events";
import { type StudySessionRow } from "./study-session-access";

const lessonIdsSchema = z.object({ lessonId: z.string() });

/** Replaying a completed block must roll back its early learner mark. */
class LessonBlockUnchangedError extends Error {
  override name = "LessonBlockUnchangedError";
}

function readFinishedLessonId(contentIds: unknown): string | null {
  return lessonIdsSchema.safeParse(contentIds).data?.lessonId ?? null;
}

async function getAcceptedLessonIds(block: StudySessionBlock): Promise<string[]> {
  if (block.lessonId) {
    return [block.lessonId];
  }

  const chapterId = readBlockPayload(block).chapterId;

  if (!chapterId) {
    return [];
  }

  const rows = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    where: { chapterId },
  });

  return rows.map((row) => row.lessonId);
}

/** Accepts completed lesson and replay rows; chapter placeholders accept any lesson in that chapter. */
export async function findLessonFinish({
  block,
  session,
  timeZone,
  userId,
}: {
  block: StudySessionBlock;
  session: Pick<StudySessionRow, "localDate">;
  timeZone: string;
  userId: string;
}) {
  const lessonIds = await getAcceptedLessonIds(block);

  if (lessonIds.length === 0) {
    return null;
  }

  const since = block.startedAt ?? getStartOfLocalDay({ localDate: session.localDate, timeZone });

  const finished = {
    AND: [
      {
        OR: lessonIds.map((lessonId) => ({
          RAW: (row) => jsonAt(row.contentIds, ["lessonId"]).eq(lessonId),
        })),
      },
      NOT_A_CAPSULE,
    ],
    endedAt: { gte: since },
    kind: { in: ["lesson", "review"] },
    userId,
  } satisfies Filter<"learningEvents">;

  const bound = await db.query.learningEvents.findFirst({
    orderBy: { endedAt: "desc" },
    where: {
      ...finished,
      RAW: (row) => jsonAt(row.contentIds, ["studySessionBlockId"]).eq(block.id),
    },
  });

  // A bound completion must not be reassigned to a different replay of the same lesson.
  if (bound || readBlockPayload(block).returning === "asked") {
    return bound ?? null;
  }

  const legacy = await db.query.learningEvents.findMany({
    orderBy: { endedAt: "desc" },
    where: finished,
  });

  return (
    legacy.find((event) => getString(event.contentIds, "studySessionBlockId") === null) ?? null
  );
}

/** Returns false when already done; lesson rewards were paid by its completion and must not be added again. */
async function markLessonBlockDone({
  block,
  brainPower,
  eventId,
  firstCompletion,
  goalId,
  lessonId,
  timeZone,
  userId,
}: {
  block: StudySessionBlock;
  brainPower: number;
  /** The completion that finished the lesson, which records a chapter the block finishes. */
  eventId: string;
  firstCompletion: boolean;
  goalId: string | null;
  lessonId: string | null;
  timeZone: string;
  userId: string;
}): Promise<boolean> {
  const { data: result, error } = await safeAsync(() =>
    db.transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId });

      const now = new Date();

      const count =
        (
          await tx
            .update(tables.studySessionBlocks)
            .set({
              brainPower,
              completedAt: now,
              lessonId: block.lessonId ?? lessonId,
              status: "completed",
            })
            .where(matching.studySessionBlocks({ id: block.id, status: "active" }))
        ).rowCount ?? 0;

      if (count === 0) {
        throw new LessonBlockUnchangedError("The lesson block was already settled");
      }

      await oweBlockCompletion(tx, { block, timeZone, userId });

      if (!lessonId || !firstCompletion) {
        return { languageGoals: [] };
      }

      const { languageGoals, planItemIds } = await completeLessonPlanItems(tx, {
        lessonId,
        now,
        runOrganizationId: await readGoalOrganizationId(tx, goalId),
        userId,
      });

      const chapter = await finishLessonChapters(tx, { goalId, planItemIds, userId });

      if (chapter) {
        await mergeLearningEventContentIds(tx, eventId, toFinishedChapterIds(chapter));
      }

      return { languageGoals };
    }),
  );

  if (error instanceof LessonBlockUnchangedError) {
    return false;
  }

  if (error) {
    throw error;
  }

  if (lessonId) {
    scheduleLessonCanDos({ goals: result.languageGoals, lessonId, userId });
  }

  return true;
}

export async function loadLessonResult(owned: {
  block: StudySessionBlock;
  session: Omit<StudySessionRow, "blocks">;
  timeZone: string;
  userId: string;
}) {
  const finish = await findLessonFinish(owned);

  if (!finish) {
    return null;
  }

  const lessonId = owned.block.lessonId ?? readFinishedLessonId(finish.contentIds);
  const progress = await db.query.userProgress.findFirst({ where: { userId: owned.userId } });

  const { goalId } = owned.session;

  const done =
    owned.block.status === "active" &&
    (await markLessonBlockDone({
      block: owned.block,
      brainPower: finish.brainPower,
      eventId: finish.id,
      firstCompletion: finish.kind === "lesson",
      goalId,
      lessonId,
      timeZone: owned.timeZone,
      userId: owned.userId,
    }));

  if (done) {
    trackBlockCompleted({ block: owned.block, seconds: finish.seconds, session: owned.session });
  }

  // A concurrent finisher may have written the chapter while we tried to close an active block.
  const event =
    owned.block.status === "active"
      ? foundRow(
          await db.query.learningEvents.findFirst({
            columns: { contentIds: true },
            where: { id: finish.id },
          }),
        )
      : finish;

  return {
    finish,
    finishedChapter: await readFinishedChapter(event.contentIds),
    totalBrainPower: Number(progress?.totalBrainPower ?? 0),
  };
}
