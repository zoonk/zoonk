import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const RECENT_SKILLS = 25;

export async function getUserLearnerSkills(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [states, recent] = await Promise.all([
    prisma.learnerSkill.groupBy({ _count: { id: true }, by: ["state"], where: { userId } }),
    prisma.learnerSkill.findMany({
      include: { skill: { select: { id: true, name: true } } },
      orderBy: { updatedAt: "desc" },
      take: RECENT_SKILLS,
      where: { userId },
    }),
  ]);

  return {
    recent,
    states: states.map((row) => ({ count: row._count.id, state: row.state })),
    total: states.reduce((total, row) => total + row._count.id, 0),
  };
}
