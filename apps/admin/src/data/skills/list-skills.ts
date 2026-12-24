import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { type LibraryVisibility, countRows, likePattern, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

/** Counted for the page's skills in one query each. */
async function countSkillRows(skillIds: string[]) {
  const [items, learnerSkills, lessons, prerequisites] = await Promise.all([
    prisma.orm.public.Item.where((row) => row.skillId.in(skillIds))
      .groupBy("skillId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.LearnerSkill.where((row) => row.skillId.in(skillIds))
      .where(trackedAnalyticsUserRelationWhere)
      .groupBy("skillId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.LessonSkill.where((row) => row.skillId.in(skillIds))
      .groupBy("skillId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.SkillPrerequisite.where((row) => row.skillId.in(skillIds))
      .groupBy("skillId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
  ]);

  const itemsBySkill = new Map(items.map((row) => [row.skillId, row.count]));
  const learnersBySkill = new Map(learnerSkills.map((row) => [row.skillId, row.count]));
  const lessonsBySkill = new Map(lessons.map((row) => [row.skillId, row.count]));

  const prerequisitesBySkill = new Map(prerequisites.map((row) => [row.skillId, row.count]));

  return (skillId: string) => ({
    items: itemsBySkill.get(skillId) ?? 0,
    learnerSkills: learnersBySkill.get(skillId) ?? 0,
    lessons: lessonsBySkill.get(skillId) ?? 0,
    prerequisites: prerequisitesBySkill.get(skillId) ?? 0,
  });
}

const cachedListSkills = cacheAdminData(
  async (
    limit: number,
    offset: number,
    includeMerged: boolean,
    language?: string,
    visibility?: LibraryVisibility,
    search?: string,
  ) => {
    const matching = prisma.orm.public.Skill.with(
      (skills) => language !== undefined && skills.where({ language }),
    )
      .with((skills) => visibility !== undefined && skills.where({ visibility }))
      .with((skills) => !includeMerged && skills.where({ mergedIntoId: null }))
      .with(
        (skills) =>
          search &&
          skills.where((skill) =>
            skill.normalizedName.like(likePattern.contains(normalizeString(search))),
          ),
      );

    const [skills, total] = await Promise.all([
      matching
        .orderBy([(skill) => skill.createdAt.desc(), (skill) => skill.id.desc()])
        .offset(offset)
        .limit(limit)
        .all(),
      countRows(matching),
    ]);

    const counts = await countSkillRows(skills.map((skill) => skill.id));

    return { skills: skills.map((skill) => ({ ...skill, _count: counts(skill.id) })), total };
  },
);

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
