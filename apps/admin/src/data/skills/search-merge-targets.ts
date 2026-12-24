import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { and, likePattern, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

const TARGETS_PER_SEARCH = 6;

export type SkillMergeTarget = { id: string; learners: number; name: string };

/**
 * Skills a duplicate can merge into, by name. Core decides whether a merge is allowed; this only
 * leaves out the ones it would refuse, so staff don't pick a skill that can't be the survivor.
 */
export const searchSkillMergeTargets = cacheAdminData(
  async (duplicateId: string, query: string): Promise<SkillMergeTarget[]> => {
    const duplicate = await prisma.orm.public.Skill.where({ id: duplicateId })
      .select("language", "ownerId", "targetLanguage", "visibility")
      .first();

    if (!duplicate) {
      return [];
    }

    const skills = await prisma.orm.public.Skill.where({ ...duplicate, mergedIntoId: null })
      .where((skill) =>
        and(
          skill.id.neq(duplicateId),
          skill.normalizedName.like(likePattern.contains(normalizeString(query))),
        ),
      )
      .orderBy([(skill) => skill.name.asc(), (skill) => skill.id.asc()])
      .limit(TARGETS_PER_SEARCH)
      .select("id", "name")
      .all();

    const learners = await prisma.orm.public.LearnerSkill.where((row) =>
      and(row.skillId.in(skills.map((skill) => skill.id)), trackedAnalyticsUserRelationWhere(row)),
    )
      .groupBy("skillId")
      .aggregate((aggregate) => ({ count: aggregate.count() }));

    const learnersBySkill = new Map(learners.map((row) => [row.skillId, row.count]));

    return skills.map((skill) => ({ ...skill, learners: learnersBySkill.get(skill.id) ?? 0 }));
  },
);
