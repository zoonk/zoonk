import "server-only";
import { db } from "@zoonk/db";

export async function hasStudyGoal(userId: string, organizationId?: string): Promise<boolean> {
  const goal = await db.query.goals.findFirst({
    columns: { id: true },
    where: {
      kind: { ne: "explain" },
      ...(organizationId && { organizationId }),
      status: { ne: "archived" },
      userId,
    },
  });

  return Boolean(goal);
}
