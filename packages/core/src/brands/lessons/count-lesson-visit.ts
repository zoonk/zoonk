import "server-only";
import { db, sql, tables } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { getBrandProfile } from "../directory/get-brand-profile";
import { type LessonVisitInput } from "./contract";
import { pageLessonWhere } from "./page-lesson-where";

/** Adds what just happened in a lesson on a company's page to that day's counts, which name nobody. */
export async function countLessonVisit({
  brandSlug,
  input: { finished = false, opened = false, reached = [], wentOn = false },
  lessonId,
}: {
  brandSlug: string;
  input: LessonVisitInput;
  lessonId: string;
}): Promise<{ status: "counted" | "notFound" }> {
  const brand = await getBrandProfile({ brandSlug, language: "en" });

  if (!brand?.isClaimed) {
    return { status: "notFound" };
  }

  const lesson = await db.query.lessons.findFirst({
    columns: { id: true },
    where: pageLessonWhere({ lessonId, organizationId: brand.id }),
    with: { steps: { columns: { id: true }, where: { id: { in: reached }, staged: false } } },
  });

  if (!lesson) {
    return { status: "notFound" };
  }

  const day = toUTCMidnight(new Date());
  const { brandLessonDays, brandScreenDays } = tables;

  await db.transaction(async (tx) => {
    if (finished || opened || wentOn) {
      await tx
        .insert(brandLessonDays)
        .values({
          day,
          finished: Number(finished),
          lessonId,
          opened: Number(opened),
          wentOn: Number(wentOn),
        })
        .onConflictDoUpdate({
          set: {
            finished: sql`${brandLessonDays.finished} + excluded.finished`,
            opened: sql`${brandLessonDays.opened} + excluded.opened`,
            wentOn: sql`${brandLessonDays.wentOn} + excluded.went_on`,
          },
          target: [brandLessonDays.lessonId, brandLessonDays.day],
        });
    }

    if (lesson.steps.length > 0) {
      await tx
        .insert(brandScreenDays)
        .values(
          lesson.steps
            .map(({ id }) => id)
            .toSorted()
            .map((stepId) => ({ day, reached: 1, stepId })),
        )
        .onConflictDoUpdate({
          set: { reached: sql`${brandScreenDays.reached} + 1` },
          target: [brandScreenDays.stepId, brandScreenDays.day],
        });
    }
  });

  return { status: "counted" };
}
