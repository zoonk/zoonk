import "server-only";
import {
  type Exam,
  type Filter,
  type TransactionClient,
  asc,
  db,
  eq,
  matching,
  tables,
} from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCacheTag,
  getCourseRouteCacheTag,
  getExamBlueprintCacheTag,
  getExamCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
} from "../../cache/tags";
import { markPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { joinReadings } from "./_utils/join-readings";
import { type ExamReading, WITH_EXAM, toExamReading } from "./exam-reading";
import { lockExam } from "./lock-exam";
import { oweExamPageWords } from "./owe-exam-page-words";

async function loadReadings(
  examIds: readonly string[],
  client: TransactionClient,
): Promise<ExamReading[]> {
  const rows = await client.query.examBlueprints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { examId: { in: [...examIds] } },
    with: WITH_EXAM,
  });

  return rows.map((row) => toExamReading(row));
}

/** A job, phase or paper the exam already has in that language becomes one with it. */
async function moveReading(
  tx: TransactionClient,
  {
    examId,
    others,
    reading,
  }: { examId: string; others: readonly ExamReading[]; reading: ExamReading },
): Promise<void> {
  const twin = others.find(
    (other) =>
      other.examId === examId &&
      other.language === reading.language &&
      other.roleKey === reading.roleKey,
  );

  await (twin
    ? joinReadings(tx, { from: reading, into: twin })
    : tx
        .update(tables.examBlueprints)
        .set({ examId })
        .where(eq(tables.examBlueprints.id, reading.id)));
}

/** One page a language stays, one people can open before one they can't, and the other leads to it. */
async function movePages(
  tx: TransactionClient,
  { fromId, intoId }: { fromId: string; intoId: string },
): Promise<void> {
  const pages = await tx.query.courses.findMany({
    columns: { examId: true, id: true, isPublished: true, language: true },
    where: { examId: { in: [fromId, intoId] } },
  });

  for (const page of pages.filter(({ examId }) => examId === fromId)) {
    const twin = pages.find(
      ({ examId, language }) => examId === intoId && language === page.language,
    );

    const stays = !twin || (page.isPublished && !twin.isPublished);
    const [kept, retired] = stays ? [page, twin] : [twin, page];

    if (retired) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.courses)
        .set({ examId: null, familyId: null, listedAsId: kept.id })
        .where(matching.courses({ OR: [{ id: retired.id }, { listedAsId: retired.id }] }));
    }

    // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
    await tx.update(tables.courses).set({ examId: intoId }).where(eq(tables.courses.id, kept.id));
  }

  // The pages that stay are each other's translations now.
  const family = await tx.query.courses.findFirst({
    columns: { familyId: true },
    where: { examId: intoId, familyId: { isNotNull: true } },
  });

  if (family) {
    await tx
      .update(tables.courses)
      .set({ familyId: family.familyId })
      .where(eq(tables.courses.examId, intoId));
  }
}

/**
 * One transaction that changes which readings two exams have. `goals` are the ones whose plan it
 * changes: theirs lock first, as a learner's own writes do, then the exams. Every cached read that
 * shows either exam, its pages or those goals is out of date after it. Null, with nothing written,
 * when another write merged one of them, or moved what `write` was asked for, in the meantime.
 */
async function writeExams({
  examIds,
  goals,
  write,
}: {
  examIds: [string, string];
  goals: Filter<"goals">;
  /** False when what it was asked to change isn't there anymore. */
  write: (tx: TransactionClient) => Promise<boolean>;
}): Promise<{ learners: number } | null> {
  const [pages, learners] = await Promise.all([
    db.query.courses.findMany({
      columns: { id: true, slug: true },
      where: { examId: { in: examIds } },
    }),
    db.query.goals.findMany({ columns: { userId: true }, where: goals }),
  ]);

  const written = await db.transaction(async (tx) => {
    const plans = await tx.query.plans.findMany({ columns: { id: true }, where: { goal: goals } });
    await markPlansChanged(tx, { planIds: plans.map((plan) => plan.id) });

    for (const examId of examIds.toSorted()) {
      // oxlint-disable-next-line no-await-in-loop -- Every write locks the two in the same order.
      if ((await lockExam(tx, examId)).id !== examId) {
        return false;
      }
    }

    return write(tx);
  });

  if (!written) {
    return null;
  }

  const userIds = [...new Set(learners.map(({ userId }) => userId))];
  const readings = await loadReadings(examIds, db);

  revalidateCourseContent([
    COURSE_LIST_CACHE_TAG,
    ...examIds.map((id) => getExamCacheTag(id)),
    ...readings.map(({ id }) => getExamBlueprintCacheTag(id)),
    ...pages.flatMap(({ id, slug }) => [
      getCourseCacheTag(id),
      getCourseRouteCacheTag({ brandSlug: AI_ORG_SLUG, courseSlug: slug }),
    ]),
    ...userIds.flatMap((id) => [getGoalsCacheTag(id), getLearnerModelCacheTag(id)]),
  ]);

  return { learners: userIds.length };
}

/** Two names of one exam: its jobs, phases and papers go to `into`, and `from` leads there. */
export function joinExams({
  fromId,
  intoId,
}: {
  fromId: string;
  intoId: string;
}): Promise<{ learners: number } | null> {
  return writeExams({
    examIds: [fromId, intoId],
    goals: { examId: fromId },
    write: async (tx) => {
      const readings = await loadReadings([fromId, intoId], tx);

      for (const reading of readings.filter(({ examId }) => examId === fromId)) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
        await moveReading(tx, { examId: intoId, others: readings, reading });
      }

      // The goals with no notice yet: the others follow theirs.
      await tx.update(tables.goals).set({ examId: intoId }).where(eq(tables.goals.examId, fromId));

      await movePages(tx, { fromId, intoId });

      await tx
        .update(tables.exams)
        .set({ mergedIntoId: intoId })
        .where(matching.exams({ OR: [{ id: fromId }, { mergedIntoId: fromId }] }));

      await oweExamPageWords(tx, intoId);
      return true;
    },
  });
}

/** Two readings of one job, phase or paper: the learners of `from` study `into` from now on. */
export function joinExamJobs({
  from,
  into,
}: {
  from: ExamReading;
  into: ExamReading;
}): Promise<{ learners: number } | null> {
  return writeExams({
    examIds: [from.examId, into.examId],
    goals: { examBlueprintId: from.id },
    write: async (tx) => {
      const readings = await loadReadings([into.examId], tx);

      if (![from, into].every(({ id }) => readings.some((reading) => reading.id === id))) {
        return false;
      }

      await joinReadings(tx, { from, into });
      await oweExamPageWords(tx, into.examId);
      return true;
    },
  });
}

/** A job, phase or paper read for the wrong exam goes to its own, with its learners. */
export function moveExamJob({
  exam,
  reading,
}: {
  exam: Pick<Exam, "id">;
  reading: ExamReading;
}): Promise<{ learners: number } | null> {
  return writeExams({
    examIds: [reading.examId, exam.id],
    goals: { examBlueprintId: reading.id },
    write: async (tx) => {
      const readings = await loadReadings([reading.examId, exam.id], tx);
      const siblings = readings.filter(({ examId }) => examId === reading.examId);

      // The exam's last one leaves nothing behind for its page: merging the exam moves that too.
      if (siblings.length < 2 || !siblings.some(({ id }) => id === reading.id)) {
        return false;
      }

      await moveReading(tx, { examId: exam.id, others: readings, reading });
      await oweExamPageWords(tx, reading.examId);
      await oweExamPageWords(tx, exam.id);
      return true;
    },
  });
}
