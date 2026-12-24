import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, count, db, matching, sameAs, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

const TARGETS_PER_SEARCH = 6;

export type SkillMergeTarget = { id: string; learners: number; name: string };

/**
 * Skills a duplicate can merge into, by name. Core decides whether a merge is allowed; this only
 * leaves out the ones it would refuse, so staff don't pick a skill that can't be the survivor.
 */
export async function searchSkillMergeTargets(
  duplicateId: string,
  query: string,
): Promise<SkillMergeTarget[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  const duplicate = await db.query.skills.findFirst({
    columns: { language: true, ownerId: true, targetLanguage: true, visibility: true },
    where: { id: duplicateId },
  });

  if (!duplicate) {
    return [];
  }

  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    limit: TARGETS_PER_SEARCH,
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: {
      id: { ne: duplicateId },
      language: duplicate.language,
      mergedIntoId: { isNull: true },
      normalizedName: { like: `%${escapeLike(normalizeString(query))}%` },
      ownerId: sameAs(duplicate.ownerId),
      targetLanguage: sameAs(duplicate.targetLanguage),
      visibility: duplicate.visibility,
    },
  });

  const learners = await db
    .select({ skillId: tables.learnerSkills.skillId, total: count() })
    .from(tables.learnerSkills)
    .where(
      matching.learnerSkills({
        skillId: { in: skills.map((skill) => skill.id) },
        ...trackedAnalyticsUserRelationWhere,
      }),
    )
    .groupBy(tables.learnerSkills.skillId);

  const learnersBySkill = new Map(learners.map((row) => [row.skillId, row.total]));

  return skills.map((skill) => ({ ...skill, learners: learnersBySkill.get(skill.id) ?? 0 }));
}
