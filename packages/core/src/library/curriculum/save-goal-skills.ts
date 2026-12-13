import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { type CourseLevel, prisma } from "@zoonk/db";
import { type LibraryProvenance } from "../_utils/library-rows";
import { contentIdentityKey, getContentCountryScope } from "../content-country";
import { setSkillsPrerequisites } from "../skills/create-skill";
import {
  type CurriculumAnalytics,
  type CurriculumScope,
  type GraphCourseScope,
  getGraphCourseScope,
} from "./curriculum-scope";
import { resolveScopeSkills } from "./resolve-lesson-skills";

export type GoalSkillGraph = Awaited<ReturnType<typeof generateSkillGraph>>["data"];
type GraphSkill = GoalSkillGraph["skills"][number];

/** A reused skill is still the Library's when it's still public and was never merged away. */
async function findReusedIds({
  scope,
  skills,
}: {
  scope: CurriculumScope;
  skills: readonly GraphSkill[];
}): Promise<Set<string>> {
  const libraryIds = skills.flatMap((skill) => skill.libraryId ?? []);

  if (scope.ownerId || libraryIds.length === 0) {
    return new Set();
  }

  const rows = await prisma.skill.findMany({
    select: { id: true },
    where: {
      audience: scope.audience ?? null,
      country: getContentCountryScope(scope),
      id: { in: libraryIds },
      language: scope.language,
      mergedIntoId: null,
      targetLanguage: scope.targetLanguage,
      visibility: "public",
    },
  });

  return new Set(rows.map((row) => row.id));
}

/** Internal workflow bridge: the owner must come from the goal the public boundary authorized. */
async function saveGoalSkillsInScope({
  analytics,
  provenance,
  scope,
  serviceTier,
  skills,
}: {
  analytics?: CurriculumAnalytics;
  provenance: LibraryProvenance;
  scope: CurriculumScope;
  serviceTier?: ServiceTier;
  skills: readonly GraphSkill[];
}): Promise<Record<string, string>> {
  const reused = await findReusedIds({ scope, skills });
  const isReused = (skill: GraphSkill) => Boolean(skill.libraryId && reused.has(skill.libraryId));
  const fresh = skills.filter((skill) => !isReused(skill));

  const ids = await resolveScopeSkills({
    analytics,
    provenance,
    scope,
    serviceTier,
    skills: fresh.map((skill) => ({ ...skill, course: skill.subject ?? skill.area })),
  });

  const freshIds = new Map(fresh.map((skill, index) => [skill.key, ids[index] ?? ""]));

  return Object.fromEntries(
    skills.map((skill) => [
      skill.key,
      isReused(skill) ? (skill.libraryId ?? "") : (freshIds.get(skill.key) ?? ""),
    ]),
  );
}

export async function saveGoalSkills({
  courses,
  ...input
}: Parameters<typeof saveGoalSkillsInScope>[0] & {
  courses?: readonly GraphCourseScope[];
}): Promise<Record<string, string>> {
  if (!courses) {
    return saveGoalSkillsInScope(input);
  }

  const scopes = new Map(
    courses.map((course) => [course.key, getGraphCourseScope({ course, scope: input.scope })]),
  );

  const unscoped = getGraphCourseScope({ scope: input.scope });

  const groups = Map.groupBy(input.skills, (skill) => {
    const { audience, country } = scopes.get(skill.course) ?? unscoped;
    return contentIdentityKey({ audience, country: country ?? null, key: "" });
  });

  const saved = await Promise.all(
    [...groups.values()].map((skills) =>
      saveGoalSkillsInScope({
        ...input,
        scope: scopes.get(skills[0]?.course ?? "") ?? unscoped,
        skills,
      }),
    ),
  );

  return Object.fromEntries(saved.flatMap((ids) => Object.entries(ids)));
}

/** The links a reused skill doesn't have yet, so a graph that adds none writes nothing. */
async function listNewLinks(
  listed: ReadonlyMap<string, readonly string[]>,
): Promise<Map<string, string[]>> {
  const existing = await prisma.skillPrerequisite.findMany({
    select: { prerequisiteId: true, skillId: true },
    where: { skillId: { in: [...listed.keys()] } },
  });

  const has = new Set(existing.map((edge) => `${edge.skillId}:${edge.prerequisiteId}`));

  return new Map(
    [...listed].flatMap(([skillId, prerequisiteIds]) => {
      const fresh = prerequisiteIds.filter((id) => id !== skillId && !has.has(`${skillId}:${id}`));
      return fresh.length > 0 ? [[skillId, fresh] as const] : [];
    }),
  );
}

export async function linkGoalSkillPrerequisites({
  idsByKey,
  skills,
}: {
  idsByKey: Readonly<Record<string, string>>;
  skills: readonly Pick<GraphSkill, "key" | "libraryId" | "prerequisites">[];
}): Promise<void> {
  const among = new Set(Object.values(idsByKey).filter(Boolean));

  const list = (reused: boolean) =>
    skills.reduce((bySkill, skill) => {
      const skillId = idsByKey[skill.key];

      if (!skillId || (skillId === skill.libraryId) !== reused) {
        return bySkill;
      }

      const prerequisiteIds = skill.prerequisites.flatMap((key) => idsByKey[key] ?? []);
      return bySkill.set(skillId, [...(bySkill.get(skillId) ?? []), ...prerequisiteIds]);
    }, new Map<string, string[]>());

  // A reused skill keeps every link it has, since one graph never rewrites another's; it only
  // gains the ones this graph adds, such as what a goal's opening skill builds on.
  await setSkillsPrerequisites({
    addedBySkill: await listNewLinks(list(true)),
    among,
    prerequisitesBySkill: list(false),
  });
}

/** Internal workflow bridge: the band each saved skill is taught in, for skills that have one. */
export async function readSkillLevels(
  skillIds: readonly string[],
): Promise<Record<string, CourseLevel>> {
  const rows = await prisma.skill.findMany({
    select: { id: true, level: true },
    where: { id: { in: [...skillIds] } },
  });

  return Object.fromEntries(rows.flatMap((row) => (row.level ? [[row.id, row.level]] : [])));
}
