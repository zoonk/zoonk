import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type AdminTarget } from "@/lib/admin-target";
import { formatCount } from "@/lib/format";
import { mergeTargetsOf } from "@zoonk/core/library/skills/skill-merge-scope";
import { asc, count, db, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

const TARGETS_PER_SEARCH = 6;

export async function searchSkillMergeTargets(
  duplicateId: string,
  query: string,
): Promise<AdminTarget[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  const duplicate = await db.query.skills.findFirst({ where: { id: duplicateId } });

  if (!duplicate) {
    return [];
  }

  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    limit: TARGETS_PER_SEARCH,
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: {
      ...mergeTargetsOf(duplicate),
      normalizedName: { like: `%${escapeLike(normalizeString(query))}%` },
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

  return skills.map((skill) => ({
    ...skill,
    note: formatCount(learnersBySkill.get(skill.id) ?? 0, "learner"),
  }));
}
