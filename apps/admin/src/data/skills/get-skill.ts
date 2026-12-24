import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const skillLinkSelect = { id: true, language: true, name: true } as const;

export type AdminSkill = NonNullable<Awaited<ReturnType<typeof getSkill>>>;

export async function getSkill(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.skill.findUnique({
    include: {
      _count: { select: { chapters: true, items: true, lessons: true } },
      mergedInto: { select: skillLinkSelect },
      mergedSkills: { orderBy: { name: "asc" }, select: skillLinkSelect },
      owner: { select: { email: true, id: true, name: true } },
    },
    where: { id: skillId },
  });
}
