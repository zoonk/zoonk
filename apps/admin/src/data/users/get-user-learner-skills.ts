import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { count, db, eq, tables } from "@zoonk/db";

const RECENT_SKILLS = 25;

export async function getUserLearnerSkills(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [states, recent] = await Promise.all([
    db
      .select({ count: count(), state: tables.learnerSkills.state })
      .from(tables.learnerSkills)
      .where(eq(tables.learnerSkills.userId, userId))
      .groupBy(tables.learnerSkills.state),
    db.query.learnerSkills.findMany({
      limit: RECENT_SKILLS,
      orderBy: { updatedAt: "desc" },
      where: { userId },
      with: { skill: { columns: { id: true, name: true } } },
    }),
  ]);

  return { recent, states, total: states.reduce((total, row) => total + row.count, 0) };
}
