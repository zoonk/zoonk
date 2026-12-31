import "server-only";
import { type TransactionClient, and, db, isNotNull, matching, sql, tables } from "@zoonk/db";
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

/** The least time someone gives a screen before it could be read. */
const SCREEN_MS = 1000;

/** An app says a lesson is opened as its first screen is left, and finished as its last one shows. */
const SCREENS_OUTSIDE = 2;

/**
 * When someone must have opened a lesson to be done with it now. A lesson of two screens is opened
 * and finished by one press, so what an app says of each comes in any order.
 */
function mustOpenBy({ now, screens }: { now: Date; screens: number }): Date | null {
  const between = screens - SCREENS_OUTSIDE;
  return between > 0 ? new Date(now.getTime() - between * SCREEN_MS) : null;
}

/** What a finish is checked against, since an app only claims it. */
async function noteOpened(
  tx: TransactionClient,
  {
    lessonId,
    now,
    organizationId,
    userId,
  }: { lessonId: string; now: Date; organizationId: string; userId: string },
): Promise<void> {
  await tx
    .update(tables.brandPeople)
    .set({ lessonOpenedAt: now, openLessonId: lessonId })
    .where(
      and(
        matching.brandPeople({ organizationId, userId }),
        isNotNull(tables.brandPeople.consentedAt),
      ),
    );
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
    with: { steps: { columns: { id: true }, where: { staged: false } } },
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
    const stepIds = steps.map(({ id }) => id).filter((id) => reached.includes(id));
    await addToDay(tx, { finished, lessonId, now, opened, stepIds, wentOn });

    if (!userId) {
      return;
    }

    // Before the opening is noted, so one request never says both.
    if (finished) {
      await savePageFinish(tx, {
        lessonId,
        lessonTitle: title,
        now,
        openedBy: mustOpenBy({ now, screens: steps.length }),
        organizationId,
        userId,
      });
    }

    if (opened) {
      await noteOpened(tx, { lessonId, now, organizationId, userId });
    }
  });

  return { status: "counted" };
}
