import { apportion } from "@zoonk/utils/apportion";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { findSubjectPartShare } from "../../library/exams/subject-membership";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";
import { type PlannerLesson, assignLessonSkills } from "./plan-units";

const PLAN_EPSILON = 1e-6;

type TopicGroup = NonNullable<ExamStructure["subjects"][number]["topicGroups"]>[number];
/** `areas` limits a part's domain to its own subject's skills, which can share topics with others. */
type Domain = TopicGroup & { areas?: readonly string[]; share: number };

export function getExamDomainGroups(groups: readonly TopicGroup[] = []): Domain[] {
  const shared = groups.filter(
    (group): group is Domain =>
      typeof group.share === "number" && group.share >= 0 && group.share <= 1,
  );

  const total = shared.reduce((sum, group) => sum + group.share, 0);
  const unique = new Set(groups.map((group) => group.name));

  return shared.length === groups.length &&
    unique.size === groups.length &&
    Math.abs(total - 1) < PLAN_EPSILON
    ? shared
    : [];
}

/** Areas whose skills split one whole by `groups`' official shares. */
type DomainUnit = { areas: readonly string[]; groups: readonly Domain[] };

export type ExamDomains = readonly DomainUnit[];

type Subject = ExamStructure["subjects"][number];

/**
 * A part whose domains are its subjects, each subject one domain holding its own topics. A subject
 * whose headings carry shares splits its part share among them, so both levels size its skills;
 * the subject's name keeps a heading other subjects repeat apart.
 */
function listPartUnits({
  areasOf,
  subjects,
}: {
  areasOf: (subject: string) => readonly string[];
  subjects: readonly Subject[];
}): (DomainUnit & { nested: string[] })[] {
  const parts = new Set(
    subjects.flatMap(({ partShares = [] }) => partShares.map(({ part }) => part)),
  );

  return [...parts].flatMap((part) => {
    const members = subjects.flatMap((subject) => {
      const found = findSubjectPartShare({ part, subject });
      return found ? [{ found, headings: getExamDomainGroups(subject.topicGroups), subject }] : [];
    });

    const groups = getExamDomainGroups(
      members.flatMap(({ found, headings, subject }) =>
        headings.length > 0
          ? headings.map((heading) => ({
              ...heading,
              areas: areasOf(subject.name),
              name: `${subject.name}: ${heading.name}`,
              share: found.share * heading.share,
            }))
          : [
              {
                areas: areasOf(subject.name),
                basis: found.basis,
                citation: found.citation,
                name: subject.name,
                ...(found.questions && { questions: found.questions }),
                share: found.share,
                topics: [
                  ...subject.topics,
                  ...(subject.topicGroups ?? []).flatMap((group) => group.topics),
                ],
              },
            ],
      ),
    );

    return groups.length > 0
      ? [
          {
            areas: members.flatMap(({ subject }) => areasOf(subject.name)),
            groups,
            nested: members.flatMap(({ headings, subject }) =>
              headings.length > 0 ? [subject.name] : [],
            ),
          },
        ]
      : [];
  });
}

/**
 * Domains sized within each area of a subject whose headings carry official shares, and across the
 * areas of a part's subjects when those subjects are the part's domains.
 */
export function readExamDomains(
  structure: ExamStructure | null,
  areasBySubject: ReadonlyMap<string, readonly string[]>,
): { examDomains?: ExamDomains } {
  const subjects = structure?.subjects ?? [];
  const areasOf = (name: string) => areasBySubject.get(name) ?? [];
  const partUnits = listPartUnits({ areasOf, subjects });
  const nested = new Set(partUnits.flatMap((unit) => unit.nested));

  const headingUnits = subjects.flatMap(({ name, topicGroups }) => {
    const groups = nested.has(name) ? [] : getExamDomainGroups(topicGroups);
    return groups.length > 0 ? areasOf(name).map((area) => ({ areas: [area], groups })) : [];
  });

  const examDomains = [
    ...headingUnits,
    ...partUnits.map(({ areas, groups }) => ({ areas, groups })),
  ];

  return examDomains.length > 0 ? { examDomains } : {};
}

type SizedSkill = { estimate: number; fixed: boolean; floor: number; skill: PlanGraphSkill };

function findBestDomains({
  groups,
  skill,
}: {
  groups: readonly Domain[];
  skill: PlanGraphSkill;
}): Domain[] {
  const matches = groups.map((group) =>
    group.areas && !(skill.area && group.areas.includes(skill.area))
      ? 0
      : (skill.topics?.filter((topic) => group.topics.includes(topic)).length ?? 0),
  );

  const most = Math.max(...matches);
  return most > 0 ? groups.filter((_, index) => matches[index] === most) : [];
}

/**
 * Each skill goes to the heading most of its topics are under. A skill tied between headings goes
 * to the one with the fewest skills so far, so a heading only such a skill covers still has one.
 */
function assignDomains({
  groups,
  skills,
}: {
  groups: readonly Domain[];
  skills: readonly SizedSkill[];
}) {
  const best = new Map(
    skills.map((sized) => [sized, findBestDomains({ groups, skill: sized.skill })]),
  );

  const counts = new Map(groups.map((group) => [group, 0]));
  const chosen = new Map<SizedSkill, Domain>();

  const choose = (sized: SizedSkill, group: Domain) => {
    chosen.set(sized, group);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  };

  best.forEach(([only, ...others], sized) => {
    if (only && others.length === 0) {
      choose(sized, only);
    }
  });

  best.forEach((tied, sized) => {
    const fewest = tied.toSorted(
      (first, second) => (counts.get(first) ?? 0) - (counts.get(second) ?? 0),
    )[0];

    if (fewest && tied.length > 1) {
      choose(sized, fewest);
    }
  });

  return Map.groupBy(skills, (sized) => chosen.get(sized));
}

function sizeSubject({
  groups,
  skills,
}: {
  groups: readonly Domain[];
  skills: readonly SizedSkill[];
}): PlanGraphSkill[] {
  const assigned = assignDomains({ groups, skills });
  const parts = groups.map((group) => ({ group, skills: assigned.get(group) ?? [] }));

  if (parts.some((part) => part.skills.length === 0)) {
    return [];
  }

  const total = parts.reduce(
    (sum, part) =>
      sum + part.skills.reduce((count, skill) => count + Math.max(skill.floor, skill.estimate), 0),
    0,
  );

  const shares = groups.map((group) => group.share);
  const targets = apportion({ total, weights: shares });
  const floors = parts.map((part) => part.skills.reduce((sum, skill) => sum + skill.floor, 0));
  const missing = Math.max(0, total - floors.reduce((sum, floor) => sum + floor, 0));
  const canGrow = parts.map((part) => part.skills.some((skill) => !skill.fixed));

  const deficits = targets.map((target, index) =>
    canGrow[index] ? Math.max(0, target - (floors[index] ?? 0)) : 0,
  );

  const weights = deficits.some(Boolean) ? deficits : canGrow.map(Number);
  const extras = canGrow.some(Boolean) ? apportion({ total: missing, weights }) : [];

  return parts.flatMap(({ group, skills: inDomain }, index) => {
    const open = inDomain.filter(({ fixed }) => !fixed);

    const additions = apportion({
      total: extras[index] ?? 0,
      weights: open.map(({ estimate, floor }) => Math.max(0, estimate - floor)),
    });

    const added = new Map(
      open.map(({ skill }, position) => [skill.skillId, additions[position] ?? 0]),
    );

    return inDomain.map(({ estimate, fixed, floor, skill }) => ({
      ...skill,
      domain: { estimate, name: group.name, share: group.share },
      lessons: fixed ? skill.lessons : floor + (added.get(skill.skillId) ?? 0),
    }));
  });
}

export function sizeExamDomains({
  domains,
  graph,
  lessons,
  settled,
  written = new Set(),
}: {
  domains?: ExamDomains;
  graph: PlanGraph;
  lessons: readonly PlannerLesson[];
  settled: ReadonlySet<string>;
  written?: ReadonlySet<string>;
}): PlanGraph {
  if (!domains && !graph.skills.some((skill) => skill.domain)) {
    return graph;
  }

  const byArea = Map.groupBy(graph.skills, (skill) => skill.area);

  const authored = Map.groupBy(
    assignLessonSkills({ lessons, skills: graph.skills }).values(),
    (id) => id,
  );

  const sized = new Map(
    (domains ?? []).flatMap(({ areas, groups }) => {
      const skills = areas
        .flatMap((area) => byArea.get(area) ?? [])
        .flatMap((skill) => {
          if (skill.extra || skill.outcome || written.has(skill.skillId)) {
            return [];
          }

          const estimate = skill.domain?.estimate ?? skill.lessons;
          const taught = Math.max(1, authored.get(skill.skillId)?.length ?? 0);
          const done = settled.has(skill.skillId);

          // Lessons a course holds past the topic's own size don't make it bigger.
          const floor = done ? Math.max(taught, skill.lessons) : Math.min(taught, estimate);

          return [{ estimate, fixed: done || Boolean(skill.outlined), floor, skill }];
        });

      return sizeSubject({ groups, skills }).map((skill) => [skill.skillId, skill] as const);
    }),
  );

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const adjusted = sized.get(skill.skillId);

      if (adjusted || !skill.domain) {
        return adjusted ?? skill;
      }

      const { domain, ...unweighted } = skill;
      const fixed = skill.outlined || settled.has(skill.skillId) || written.has(skill.skillId);
      return { ...unweighted, lessons: fixed ? skill.lessons : domain.estimate };
    }),
  };
}
