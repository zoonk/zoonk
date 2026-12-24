import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export type AdminSkill = NonNullable<Awaited<ReturnType<typeof getSkill>>>;

export async function getSkill(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.Skill.where({ id: skillId })
    .include("chapters", (chapters) => chapters.count())
    .include("items", (items) => items.count())
    .include("lessons", (lessons) => lessons.count())
    .include("mergedInto", (skill) => skill.select("id", "language", "name"))
    .include("mergedSkills", (skills) =>
      skills.orderBy((skill) => skill.name.asc()).select("id", "language", "name"),
    )
    .include("owner", (owner) => owner.select("email", "id", "name"))
    .first();
}
