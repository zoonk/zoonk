import { getSkillArea } from "./graph-areas";
import { type PlanGraphSkill } from "./plan-state";
import { listBuiltOnSkills } from "./skill-order";

type Prerequisites = ReadonlyMap<string, readonly string[]>;
type Area = { name: string; skillIds: string[]; uses: ReadonlyMap<string, number> };

/** Areas are related once this share of one's skills can't be learned without the other. */
const RELATED_SHARE = 0.2;

/** An area is the next part of another once most of its skills can't be learned without it. */
const SAME_SUBJECT_SHARE = 0.51;

function toArea({
  areaOf,
  name,
  prerequisites,
  skills,
}: {
  areaOf: ReadonlyMap<string, string>;
  name: string;
  prerequisites: Prerequisites;
  skills: readonly PlanGraphSkill[];
}): Area {
  const skillIds = skills.map((skill) => skill.skillId);

  const needed = skillIds.flatMap((skillId) => {
    const builtOn = listBuiltOnSkills({ prerequisites, skillIds: [skillId] });
    return [...new Set([...builtOn].flatMap((id) => areaOf.get(id) ?? []))];
  });

  return {
    name,
    skillIds,
    uses: new Map(
      [...Map.groupBy(needed, (area) => area)].map(([area, own]) => [
        area,
        own.length / skillIds.length,
      ]),
    ),
  };
}

function joinAreas({ areas, share }: { areas: readonly Area[]; share: number }): Set<string>[] {
  return areas.reduce<Set<string>[]>((groups, { name, uses }) => {
    const linked = new Set([
      name,
      ...[...uses].flatMap(([area, use]) => (use >= share ? area : [])),
    ]);

    const joined = groups.filter((group) => !group.isDisjointFrom(linked));
    const apart = groups.filter((group) => group.isDisjointFrom(linked));

    return [...apart, joined.reduce((all, group) => all.union(group), linked)];
  }, []);
}

/**
 * The subject each skill belongs to, for a goal made of subjects that don't build on each other,
 * such as general knowledge; null when the goal is one subject. An area that only proves the rest,
 * such as a job search, belongs to none.
 */
export function findSeparateSubjects({
  prerequisites,
  skills,
}: {
  prerequisites: Prerequisites;
  skills: readonly PlanGraphSkill[];
}): ReadonlyMap<string, string> | null {
  const taught = [...Map.groupBy(skills, (skill) => getSkillArea(skill))].filter(([, own]) =>
    own.some((skill) => !skill.outcome),
  );

  const areaOf = new Map(
    taught.flatMap(([name, own]) => own.map((skill) => [skill.skillId, name] as const)),
  );

  const areas = taught.map(([name, own]) => toArea({ areaOf, name, prerequisites, skills: own }));

  if (joinAreas({ areas, share: RELATED_SHARE }).length < 2) {
    return null;
  }

  const subjects = joinAreas({ areas, share: SAME_SUBJECT_SHARE });

  return new Map(
    areas.flatMap(({ name, skillIds }) => {
      const [subject = name] = subjects.find((names) => names.has(name)) ?? [];
      return skillIds.map((skillId) => [skillId, subject] as const);
    }),
  );
}
