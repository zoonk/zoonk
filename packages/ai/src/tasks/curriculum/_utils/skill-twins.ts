import { normalizeRounds, sumSkillHours } from "./graph-rounds";
import { type SkillGraph, normalizeCourses } from "./normalize-skill-graph";
import {
  pushPhasesAfterPrerequisites,
  removeCycles,
  sortSkillsTopologically,
} from "./order-skill-graph";
import { toNameWords } from "./skill-name-keys";

/** So a word's plural or other ending reads the same ("analysis" and "analyses"). */
const STEM_LENGTH = 5;

const LINKING_WORDS = new Set([
  "ao",
  "aos",
  "com",
  "entre",
  "how",
  "para",
  "pela",
  "pelas",
  "pelo",
  "pelos",
  "por",
  "sem",
  "sobre",
  "what",
  "why",
  "your",
]);

type NamedSkill = { area: string; key: string; name: string; subject?: string };

function toObjectStems(name: string): Set<string> {
  const [, ...object] = toNameWords(name).filter((word) => !LINKING_WORDS.has(word));
  return new Set(object.map((word) => word.slice(0, STEM_LENGTH)));
}

function sharesObject(first: ReadonlySet<string>, second: ReadonlySet<string>): boolean {
  const shared = [...first].filter((stem) => second.has(stem)).length;
  return shared > 0 && shared * 2 >= Math.min(first.size, second.size);
}

/**
 * Only names that act on the same thing go to the reuse decision, so an ENEM graph of 135 skills
 * asks about 46 of them.
 */
export function findTwinCandidates<TSkill extends NamedSkill>(
  skills: readonly TSkill[],
): { siblings: TSkill[]; skill: TSkill }[] {
  const stems = new Map(skills.map((skill) => [skill.key, toObjectStems(skill.name)]));
  const stemsOf = (skill: TSkill) => stems.get(skill.key) ?? new Set<string>();

  return skills.flatMap((skill, index) => {
    const siblings = skills
      .slice(0, index)
      .filter(
        (other) =>
          other.area === skill.area &&
          other.subject === skill.subject &&
          sharesObject(stemsOf(skill), stemsOf(other)),
      );

    return siblings.length > 0 ? [{ siblings, skill }] : [];
  });
}

function findSurvivor({ key, twins }: { key: string; twins: ReadonlyMap<string, string> }): string {
  const next = twins.get(key);
  return next && next !== key ? findSurvivor({ key: next, twins }) : key;
}

type GraphSkill = SkillGraph["skills"][number];

function needs({
  byKey,
  key,
  seen = new Set(),
  target,
}: {
  byKey: ReadonlyMap<string, GraphSkill>;
  key: string;
  seen?: Set<string>;
  target: string;
}): boolean {
  if (key === target) {
    return true;
  }

  seen.add(key);

  return (byKey.get(key)?.prerequisites ?? []).some(
    (prerequisite) => !seen.has(prerequisite) && needs({ byKey, key: prerequisite, seen, target }),
  );
}

function redirectEdges({
  graph,
  twins,
}: {
  graph: SkillGraph;
  twins: ReadonlyMap<string, string>;
}) {
  const survivorOf = (key: string) => findSurvivor({ key, twins });
  const survivors = graph.skills.filter((skill) => survivorOf(skill.key) === skill.key);

  return survivors.map((skill) => {
    const own = skill.prerequisites.map(survivorOf);
    const copies = graph.skills.filter((other) => survivorOf(other.key) === skill.key);
    const inherited = copies.flatMap((copy) => copy.prerequisites.map(survivorOf));

    return {
      inherited: [...new Set(inherited)].filter((key) => key !== skill.key && !own.includes(key)),
      skill: {
        ...skill,
        outcome: copies.some((copy) => copy.outcome),
        prerequisites: [...new Set(own)].filter((key) => key !== skill.key),
        topics: [...new Set(copies.flatMap((copy) => copy.topics))],
      },
    };
  });
}

/**
 * The earlier skill keeps its place, name, size and edges, and takes the twin's topics, outcome and
 * the prerequisites that don't need it first.
 */
export function mergeSkillTwins({
  graph,
  twins,
}: {
  graph: SkillGraph;
  twins: ReadonlyMap<string, string>;
}): SkillGraph {
  if (twins.size === 0) {
    return graph;
  }

  const redirected = redirectEdges({ graph, twins });
  const own = removeCycles(redirected.map(({ skill }) => skill));
  const byKey = new Map(own.map((skill) => [skill.key, skill]));

  const merged = own.map((skill, index) => ({
    ...skill,
    prerequisites: [
      ...skill.prerequisites,
      ...(redirected[index]?.inherited ?? []).filter(
        (key) => !needs({ byKey, key, target: skill.key }),
      ),
    ],
  }));

  const ordered = sortSkillsTopologically(pushPhasesAfterPrerequisites(removeCycles(merged)));

  const { phases, skills } = normalizeRounds({
    roundCount: Math.max(...ordered.map((skill) => skill.phase)),
    skills: ordered,
  });

  const extraSkills = graph.extraSkills?.map((skill) => ({ ...skill, phase: phases.length }));

  return {
    courses: normalizeCourses({
      courses: graph.courses,
      skills: [...skills, ...(extraSkills ?? [])],
    }),
    ...(extraSkills && { extraSkills }),
    estimatedHours: sumSkillHours(skills),
    phases,
    skills,
  };
}
