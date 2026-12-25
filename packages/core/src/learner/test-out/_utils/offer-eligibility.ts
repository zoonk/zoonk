import "server-only";
import { db, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { CAPSULE_LEDGER_KIND } from "../../../milestones/award-milestones";
import { countSkippableItems, getChapterSkills } from "./chapter-items";
import { loadTestOutPlan } from "./test-out-plan";

/** A test stopped early proved too little to withdraw the offer. */
function failedTest(event: { contentIds: unknown }) {
  return (
    isJsonObject(event.contentIds) &&
    event.contentIds.testOutPassed === "false" &&
    event.contentIds.testOutStopped !== "true"
  );
}

/** Failed offers wait for a studied chapter lesson or the next local day; direct access stays open while lessons remain. */
export async function loadBlockedTestOutChapters({
  chapterIds,
  goalId,
  known,
  now,
  timeZone,
  userId,
}: {
  chapterIds: readonly string[];
  goalId: string;
  known?: Parameters<typeof loadTestOutPlan>[1];
  now: Date;
  timeZone: string;
  userId: string;
}): Promise<Set<string>> {
  if (chapterIds.length === 0) {
    return new Set();
  }

  const start = getStartOfLocalDay({
    localDate: getDateInTimeZone({ date: now, timeZone }),
    timeZone,
  });

  const [plan, tests] = await Promise.all([
    loadTestOutPlan(goalId, known),
    db.query.learningEvents.findMany({
      orderBy: { endedAt: "desc" },
      where: {
        OR: chapterIds.map((chapterId) => ({
          RAW: (row) => jsonAt(row.contentIds, ["chapterId"]).eq(chapterId),
        })),
        endedAt: { gte: start, lte: now },
        goalId,
        lessonKind: "testOut",
        userId,
      },
    }),
  ]);

  const nothingToSkip = chapterIds.filter(
    (chapterId) =>
      countSkippableItems({ plan, skills: getChapterSkills({ chapterId, plan }) }) === 0,
  );

  const failed = tests.filter((event) => failedTest(event));

  if (failed.length === 0) {
    return new Set(nothingToSkip);
  }

  const [plannedLessons, chapterLessons] = await Promise.all([
    db.query.planItems.findMany({
      columns: { chapterId: true, lessonId: true },
      where: {
        chapterId: { in: [...chapterIds] },
        lessonId: { isNotNull: true },
        plan: { goalId },
      },
    }),
    db.query.chapterLessons.findMany({ where: { chapterId: { in: [...chapterIds] } } }),
  ]);

  const lessons = [...plannedLessons, ...chapterLessons];
  const lessonIds = [...new Set(lessons.flatMap((lesson) => lesson.lessonId ?? []))];

  const studied =
    lessonIds.length === 0
      ? []
      : await db.query.learningEvents.findMany({
          where: {
            AND: [
              {
                OR: lessonIds.map((lessonId) => ({
                  RAW: (row) => jsonAt(row.contentIds, ["lessonId"]).eq(lessonId),
                })),
              },
              {
                OR: [{ lessonKind: { isNull: true } }, { lessonKind: { ne: CAPSULE_LEDGER_KIND } }],
              },
            ],
            endedAt: { gte: start, lte: now },
            kind: { in: ["lesson", "review"] },
            userId,
          },
        });

  return new Set([
    ...nothingToSkip,
    ...chapterIds.filter((chapterId) => {
      const lastFailure = failed.find(
        (event) => isJsonObject(event.contentIds) && event.contentIds.chapterId === chapterId,
      );

      if (!lastFailure?.endedAt) {
        return false;
      }

      const failedAt = lastFailure.endedAt;

      const ids = new Set(
        lessons
          .filter((lesson) => lesson.chapterId === chapterId)
          .flatMap((lesson) => lesson.lessonId ?? []),
      );

      return !studied.some(
        (event) =>
          event.endedAt &&
          event.endedAt > failedAt &&
          isJsonObject(event.contentIds) &&
          typeof event.contentIds.lessonId === "string" &&
          ids.has(event.contentIds.lessonId),
      );
    }),
  ]);
}
