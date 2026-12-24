import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

const RECENT_SKILLS = 25;

export async function getUserLearnerSkills(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [states, recent] = await Promise.all([
    prisma.orm.public.LearnerSkill.where({ userId })
      .groupBy("state")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.LearnerSkill.where({ userId })
      .orderBy((row) => row.updatedAt.desc())
      .limit(RECENT_SKILLS)
      .include("skill", (skill) => skill.select("id", "name"))
      .all(),
  ]);

  return {
    recent: recent.map((row) => ({ ...row, skill: related(row.skill) })),
    states,
    total: states.reduce((total, row) => total + row.count, 0),
  };
}
