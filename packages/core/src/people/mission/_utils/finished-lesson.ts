import "server-only";
import { db } from "@zoonk/db";
import { CAPSULE_LEDGER_KIND } from "../../../milestones/award-milestones";

export async function hasFinishedLesson(userId: string): Promise<boolean> {
  const event = await db.query.learningEvents.findFirst({
    columns: { id: true },
    where: {
      OR: [{ lessonKind: { isNull: true } }, { lessonKind: { ne: CAPSULE_LEDGER_KIND } }],
      endedAt: { isNotNull: true },
      kind: { in: ["lesson", "review"] },
      userId,
    },
  });

  return event !== undefined;
}
