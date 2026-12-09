import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readFocusTestAsking } from "../learner/placement/focus-test-summary";

/** Workflow bridge: goalId must come from the request's authorized goal access. */
export async function isGoalInPlacementWeek({
  goalId,
  now = new Date(),
  timeZone,
}: {
  goalId: string;
  now?: Date;
  timeZone: string;
}): Promise<boolean> {
  const goal = await prisma.goal.findUnique({
    select: { createdAt: true, details: true, kind: true },
    where: { id: goalId },
  });

  if (!goal) {
    return false;
  }

  const day = { goal, localDate: getDateInTimeZone({ date: now, timeZone }), timeZone };

  if (goal.kind !== "exam") {
    return false;
  }

  // An exam goal's Focus test asks while it has subjects left, whatever the week.
  return readFocusTestAsking(day);
}
