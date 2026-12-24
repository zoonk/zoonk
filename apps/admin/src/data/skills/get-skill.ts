import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

const cachedGetSkill = cacheAdminData(async (skillId: string) =>
  prisma.orm.public.Skill.where({ id: skillId })
    .include("chapters", (chapters) => chapters.count())
    .include("items", (items) => items.count())
    .include("lessons", (lessons) => lessons.count())
    .include("mergedInto", (skill) => skill.select("id", "language", "name"))
    .include("mergedSkills", (skills) =>
      skills.orderBy((skill) => skill.name.asc()).select("id", "language", "name"),
    )
    .include("owner", (owner) => owner.select("email", "id", "name"))
    .first(),
);

export type AdminSkill = NonNullable<Awaited<ReturnType<typeof getSkill>>>;

export async function getSkill(skillId: string) {
  return cachedGetSkill(skillId);
}
