import "server-only";
import { prisma } from "@zoonk/db";
import { isConversationGoal } from "../../language/conversations/_utils/planned-unit-calls";
import { isUnitFinished, loadLanguageUnits } from "../../language/units/language-units";
import { readUnitCallFact } from "../../plans/_utils/selected-item-contract";
import { readBlockPayload } from "../block-payload";
import { isCurrentSession } from "./current-session";
import { followPlanChangeToday } from "./refresh-day-session";
import { type StudySessionRow } from "./study-session-access";

export async function refreshFinishedUnitCall({
  chapterId,
  session,
  timeZone,
}: {
  chapterId: string | null;
  session: StudySessionRow;
  timeZone: string;
}) {
  const { goal, localDate, userId } = session;

  if (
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
    select: { facts: true },
    where: { chapterId, kind: "checkpoint", plan: { goalId: goal.id }, status: "todo" },
  });

  if (!readUnitCallFact(item?.facts)) {
    return;
  }

  const units = await loadLanguageUnits(goal);
  const unit = units.find((entry) => entry.chapterId === chapterId);

  if (unit && isUnitFinished(unit)) {
    await followPlanChangeToday({ goalId: goal.id, localDate, timeZone, userId });
  }
}
