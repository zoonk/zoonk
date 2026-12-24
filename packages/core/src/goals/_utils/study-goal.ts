import "server-only";
import { and, prisma } from "@zoonk/db";

export async function hasStudyGoal(userId: string, organizationId?: string): Promise<boolean> {
  const goal = await prisma.orm.public.Goal.where((row) =>
    and(row.kind.neq("explain"), row.status.neq("archived"), row.userId.eq(userId)),
  )
    .with((query) => organizationId !== undefined && query.where({ organizationId }))
    .select("id")
    .first();

  return goal !== null;
}
