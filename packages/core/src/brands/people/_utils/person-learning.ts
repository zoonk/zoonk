import { and, prisma } from "@zoonk/db";
import { goalsSeenBy } from "../../_utils/team-only";
import { type PlanName, sharedGoals, toPlanName } from "./named-people";

export type PersonLearning = PlanName & { done: number; id: string; total: number };

/** How far they are in each thing they learn with the company, never what they know. */
export async function listLearning({
  organizationId,
  seesTeam = true,
  userId,
}: {
  organizationId: string;
  seesTeam?: boolean;
  userId: string;
}): Promise<PersonLearning[]> {
  const goals = await prisma.orm.public.Goal.where(sharedGoals(organizationId))
    .where(goalsSeenBy({ seesTeam }))
    .where({ userId })
    .orderBy((row) => row.updatedAt.desc())
    .include("plan", (planRows) =>
      planRows.include("items", (itemsRows) =>
        itemsRows
          .where((itemsRow) => and(itemsRow.kind.eq("lesson"), itemsRow.status.neq("skipped")))
          .select("status"),
      ),
    )
    .all();

  return goals.map(({ id, plan, ...goal }) => {
    const items = plan?.items ?? [];

    return {
      ...toPlanName(goal),
      done: items.filter((item) => item.status !== "todo").length,
      id,
      total: items.length,
    };
  });
}
