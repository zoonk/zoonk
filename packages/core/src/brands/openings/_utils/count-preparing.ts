import "server-only";
import { prisma } from "@zoonk/db";
import { sharedGoals } from "../../people/_utils/named-people";

/** How many people prepare for each of a company's jobs, of those who let it see what they learn. */
export async function countPreparing(organizationId: string): Promise<Map<string, number>> {
  const people = await prisma.orm.public.Goal.where(sharedGoals(organizationId))
    .where((goal) => goal.brandOpeningId.isNotNull())
    .select("brandOpeningId")
    .distinct("brandOpeningId", "userId")
    .all();

  const counts = new Map<string, number>();

  for (const { brandOpeningId } of people) {
    if (brandOpeningId) {
      counts.set(brandOpeningId, (counts.get(brandOpeningId) ?? 0) + 1);
    }
  }

  return counts;
}
