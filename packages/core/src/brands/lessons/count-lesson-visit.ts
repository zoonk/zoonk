import "server-only";
import { type TransactionClient, db, sql, tables } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { getSession, getSiteAccount } from "../../users/get-session";
import { type LessonVisitInput } from "./contract";
import { pageLessonWhere } from "./page-lesson-where";
import { savePageFinish } from "./save-page-finish";

/** Whose account the visit came from. On a company's own site, only that company learns it. */
async function findVisitorId(organizationId: string): Promise<string | null> {
  const siteAccount = await getSiteAccount();

  if (siteAccount?.site && siteAccount.site.organizationId !== organizationId) {
    return null;
  }

  const account = siteAccount ?? (await getSession());
  return account && !account.user.isAnonymous ? account.user.id : null;
}

async function addToDay(
  tx: TransactionClient,
  {
    finished,
    lessonId,
    now,
    opened,
    stepIds,
    wentOn,
  }: {
    finished: boolean;
    lessonId: string;
    now: Date;
    opened: boolean;
    stepIds: readonly string[];
    wentOn: boolean;
  },
): Promise<void> {
  const day = toUTCMidnight(now);
  const { brandLessonDays, brandScreenDays } = tables;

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

  if (stepIds.length > 0) {
    await tx
      .insert(brandScreenDays)
      // In one order, so two visits at once never wait for each other.
      .values(stepIds.toSorted().map((stepId) => ({ day, reached: 1, stepId })))
      .onConflictDoUpdate({
        set: { reached: sql`${brandScreenDays.reached} + 1` },
        target: [brandScreenDays.stepId, brandScreenDays.day],
      });
  }
}

/**
 * Adds what just happened in a lesson on a company's page to that day's counts, which name nobody,
 * and saves the first finish of someone who shares their progress with the company. Its own team
 * isn't counted.
 */
export async function countLessonVisit({
  brandSlug,
  input: { finished = false, opened = false, reached = [], wentOn = false },
  lessonId,
}: {
  brandSlug: string;
  input: LessonVisitInput;
  lessonId: string;
}): Promise<{ status: "counted" | "notFound" }> {
  const lesson = await db.query.lessons.findFirst({
    columns: { id: true, organizationId: true, title: true },
    where: pageLessonWhere({ brandSlug, lessonId }),
    with: { steps: { columns: { id: true }, where: { id: { in: reached }, staged: false } } },
  });

  if (!lesson?.organizationId) {
    return { status: "notFound" };
  }

  const { organizationId, steps, title } = lesson;
  const userId = await findVisitorId(organizationId);

  const teammate =
    userId && (await db.query.members.findFirst({ where: { organizationId, userId } }));

  if (teammate) {
    return { status: "counted" };
  }

  const now = new Date();

  await db.transaction(async (tx) => {
    const stepIds = steps.map(({ id }) => id);
    await addToDay(tx, { finished, lessonId, now, opened, stepIds, wentOn });

    if (finished && userId) {
      await savePageFinish(tx, { lessonId, lessonTitle: title, now, organizationId, userId });
    }
  });

  return { status: "counted" };
}
