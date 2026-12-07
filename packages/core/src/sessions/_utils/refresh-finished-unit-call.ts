import "server-only";
import { prisma } from "@zoonk/db";
import { isConversationGoal } from "../../language/conversations/_utils/planned-unit-calls";
import { isUnitFinished, loadLanguageUnits } from "../../language/units/language-units";
import { readBlockPayload } from "../block-payload";
import { isCurrentSession } from "./current-session";
import { followPlanChangeToday } from "./refresh-day-session";
import { STUDY_SESSION_INCLUDE } from "./study-session-access";

async function refreshGoalUnitCall({
  goalId,
  lessonId,
  timeZone,
  userId,
}: {
  goalId: string;
  lessonId: string;
  timeZone: string;
  userId: string;
}) {
  const [session, lessonItem] = await Promise.all([
    prisma.studySession.findFirst({
      include: STUDY_SESSION_INCLUDE,
      orderBy: { localDate: "desc" },
      where: { goalId, userId },
    }),
    prisma.planItem.findFirst({
      select: { chapterId: true },
      where: { chapterId: { not: null }, lessonId, plan: { goalId } },
    }),
  ]);

  const chapterId = lessonItem?.chapterId;
  const goal = session?.goal;

  if (
    !session ||
    !chapterId ||
    !goal ||
    !isConversationGoal(goal) ||
    goal.status !== "active" ||
    session.status === "completed" ||
    !isCurrentSession({ now: new Date(), session, timeZone }) ||
    session.blocks.some(
      (block) => readBlockPayload(block).checkpoint?.unitCall?.chapterId === chapterId,
    )
  ) {
    return;
  }

  const item = await prisma.planItem.findFirst({
    select: { id: true },
    where: {
      chapterId,
      facts: { gt: 0, path: ["unitCall", "minutes"] },
      kind: "checkpoint",
      plan: { goalId },
      status: "todo",
    },
  });

  if (!item) {
    return;
  }

  const units = await loadLanguageUnits(goal);
  const unit = units.find((entry) => entry.chapterId === chapterId);

  if (unit && isUnitFinished(unit)) {
    await followPlanChangeToday({ goalId, localDate: session.localDate, timeZone, userId });
  }
}

/** Safe to repeat: a retried completion runs it again, so a refresh that failed once recovers. */
export async function refreshFinishedUnitCalls({
  lessonId,
  timeZone,
  userId,
}: {
  lessonId: string;
  timeZone: string;
  userId: string;
}) {
  const goals = await prisma.goal.findMany({
    select: { id: true },
    where: { kind: "language", plan: { items: { some: { lessonId } } }, status: "active", userId },
  });

  await Promise.all(
    goals.map((goal) => refreshGoalUnitCall({ goalId: goal.id, lessonId, timeZone, userId })),
  );
}
