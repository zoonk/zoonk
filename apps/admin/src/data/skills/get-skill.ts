import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, eq, tables } from "@zoonk/db";

const skillLinkSelect = { columns: { id: true, language: true, name: true } } as const;

export type AdminSkill = NonNullable<Awaited<ReturnType<typeof getSkill>>>;

export async function getSkill(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [skill, chapters, items, lessons] = await Promise.all([
    db.query.skills.findFirst({
      where: { id: skillId },
      with: {
        mergedInto: skillLinkSelect,
        mergedSkills: { ...skillLinkSelect, orderBy: { name: "asc" } },
        owner: { columns: { email: true, id: true, name: true } },
      },
    }),
    db.$count(tables.chapterSkills, eq(tables.chapterSkills.skillId, skillId)),
    db.$count(tables.items, eq(tables.items.skillId, skillId)),
    db.$count(tables.lessonSkills, eq(tables.lessonSkills.skillId, skillId)),
  ]);

  return skill ? { ...skill, totals: { chapters, items, lessons } } : null;
}
