import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  type Filter,
  type LibraryVisibility,
  count,
  db,
  desc,
  inArray,
  matching,
  tables,
} from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

/** A relation `totals` would count every skill's rows, not only the page's. */
async function countSkillRows(skillIds: string[]) {
  const [items, learnerSkills, lessons, prerequisites] = await Promise.all([
    db
      .select({ skillId: tables.items.skillId, total: count() })
      .from(tables.items)
      .where(inArray(tables.items.skillId, skillIds))
      .groupBy(tables.items.skillId),
    db
      .select({ skillId: tables.learnerSkills.skillId, total: count() })
      .from(tables.learnerSkills)
      .where(
        matching.learnerSkills({ skillId: { in: skillIds }, ...trackedAnalyticsUserRelationWhere }),
      )
      .groupBy(tables.learnerSkills.skillId),
    db
      .select({ skillId: tables.lessonSkills.skillId, total: count() })
      .from(tables.lessonSkills)
      .where(inArray(tables.lessonSkills.skillId, skillIds))
      .groupBy(tables.lessonSkills.skillId),
    db
      .select({ skillId: tables.skillPrerequisites.skillId, total: count() })
      .from(tables.skillPrerequisites)
      .where(inArray(tables.skillPrerequisites.skillId, skillIds))
      .groupBy(tables.skillPrerequisites.skillId),
  ]);

  const itemsBySkill = new Map(items.map((row) => [row.skillId, row.total]));
  const learnersBySkill = new Map(learnerSkills.map((row) => [row.skillId, row.total]));
  const lessonsBySkill = new Map(lessons.map((row) => [row.skillId, row.total]));

  const prerequisitesBySkill = new Map(prerequisites.map((row) => [row.skillId, row.total]));

  return (skillId: string) => ({
    items: itemsBySkill.get(skillId) ?? 0,
    learnerSkills: learnersBySkill.get(skillId) ?? 0,
    lessons: lessonsBySkill.get(skillId) ?? 0,
    prerequisites: prerequisitesBySkill.get(skillId) ?? 0,
  });
}

async function cachedListSkills(
  limit: number,
  offset: number,
  includeMerged: boolean,
  language?: string,
  visibility?: LibraryVisibility,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = {
    ...(language && { language }),
    ...(visibility && { visibility }),
    ...(includeMerged ? {} : { mergedIntoId: { isNull: true } }),
    ...(search ? { normalizedName: { like: `%${escapeLike(normalizeString(search))}%` } } : {}),
  } satisfies Filter<"skills">;

  const [skills, total] = await Promise.all([
    db.query.skills.findMany({
      limit,
      offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where,
    }),
    db.$count(tables.skills, matchingAny(matching.skills, where)),
  ]);

  const counts = await countSkillRows(skills.map((skill) => skill.id));

  return { skills: skills.map((skill) => ({ ...skill, totals: counts(skill.id) })), total };
}

export type ListedSkill = Awaited<ReturnType<typeof listSkills>>["skills"][number];

export async function listSkills({
  includeMerged,
  language,
  limit,
  offset,
  search,
  visibility,
}: {
  includeMerged: boolean;
  language?: string;
  limit: number;
  offset: number;
  search?: string;
  visibility?: LibraryVisibility;
}) {
  return cachedListSkills(limit, offset, includeMerged, language, visibility, search);
}
