import { type CourseLevel } from "@zoonk/db";
import { type TopicLevel } from "../../library/exams/topic-frequency";
import { type PlanOperation } from "../plan-contract";
import { getWorth, isFoundation, weighsTopics } from "./base-worth";
import { getCoreLessons } from "./core-first";
import { getSkillArea } from "./graph-areas";
import { type ExistingPlanItem } from "./plan-items";
import {
  type BaseChoice,
  type PlanGraph,
  type PlanGraphSkill,
  type PlanSettings,
  type StoredBaseChoice,
} from "./plan-state";
import { DEFAULT_LESSON_MINUTES, type PlannerLesson, assignLessonSkills } from "./plan-units";
import { getSettledSkillIds } from "./settled-skills";
import { keepTeachingOrder } from "./skill-order";
import { countStandInLessons } from "./stand-in-size";
import { listStudiedCores } from "./studied-cores";

export type PlanBase = {
  area: string;
  choices: BaseChoice[];
  known: boolean;
  lessons: { deep: number; essential: number; quick: number };
  name: string;
  neededFor: string[];
  skillId: string;
  studied: boolean;
};

const ALL_CHOICES: BaseChoice[] = ["deep", "essential", "quick", "skip"];

function getOpenChoices({
  depth,
  known,
  studied,
}: {
  depth: boolean;
  known: boolean;
  studied: boolean;
}): BaseChoice[] {
  if (known) {
    return [];
  }

  if (studied) {
    return depth ? ["deep"] : [];
  }

  return ALL_CHOICES;
}

type BaseInput = {
  bands?: ReadonlyMap<string, CourseLevel>;
  graph: PlanGraph;
  items: readonly Pick<
    ExistingPlanItem,
    "chapterId" | "completedAt" | "kind" | "lessonId" | "skillId" | "status"
  >[];
  lessons: readonly PlannerLesson[];
  levelFloor?: CourseLevel | null;
  missedSkillIds?: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  quickLessons?: ReadonlyMap<string, PlannerLesson>;
  settings: Pick<PlanSettings, "skippedAreas">;
  topicLevels: readonly TopicLevel[];
};

function listOutcomes(graph: PlanGraph): Set<string> {
  return new Set(graph.skills.flatMap((skill) => (skill.outcome ? [skill.skillId] : [])));
}

/** Any base must lead to a later skill worth more before study history can rule it out. */
export function hasPossiblePathBases({
  graph,
  prerequisites,
  topicLevels,
}: Pick<BaseInput, "graph" | "prerequisites" | "topicLevels">): boolean {
  const skillIds = graph.skills.map(({ skillId }) => skillId);

  const builtOn = listBuiltOn({
    outcomes: listOutcomes(graph),
    prerequisites: keepTeachingOrder({ prerequisites, skillIds }),
    settled: new Set(),
    skillIds,
  });

  const asked = getWorth({ graph, topicLevels });

  return graph.skills.some(
    ({ outcome, skillId }) =>
      !outcome && builtOn.get(skillId)?.some((id) => asked(id) > asked(skillId)),
  );
}

/**
 * An outcome skill that builds on another uses its result, not the bases under it: a career's
 * résumé presents the portfolio, so the portfolio's research basics stay bases.
 */
function listBuiltOn({
  outcomes,
  prerequisites,
  settled,
  skillIds,
}: {
  outcomes: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  settled: ReadonlySet<string>;
  skillIds: readonly string[];
}): Map<string, string[]> {
  const ids = new Set(skillIds);
  const order = new Map(skillIds.map((skillId, index) => [skillId, index]));

  const dependents = [...prerequisites].reduce((map, [skillId, required]) => {
    required
      .filter(
        (id) =>
          ids.has(id) &&
          ids.has(skillId) &&
          id !== skillId &&
          !settled.has(skillId) &&
          !(outcomes.has(id) && outcomes.has(skillId)),
      )
      .forEach((id) => map.set(id, [...(map.get(id) ?? []), skillId]));

    return map;
  }, new Map<string, string[]>());

  const walk = (skillId: string, seen: Set<string>): Set<string> => {
    (dependents.get(skillId) ?? [])
      .filter((id) => !seen.has(id))
      .forEach((id) => {
        seen.add(id);
        walk(id, seen);
      });

    return seen;
  };

  return new Map(
    skillIds.map((skillId) => [
      skillId,
      [...walk(skillId, new Set())].toSorted((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
    ]),
  );
}

function listLessonMinutes({
  own,
  skill,
}: {
  own: readonly PlannerLesson[];
  skill: PlanGraphSkill;
}): number[] {
  const standIn = countStandInLessons({
    domain: skill.domain,
    lessons: skill.lessons,
    outlined: skill.outlined,
    taught: own.length,
  });

  return [
    ...own.map((lesson) => lesson.minutes),
    ...Array.from({ length: standIn }, () => DEFAULT_LESSON_MINUTES),
  ];
}

function listFinished({
  input,
  teaching,
}: {
  input: BaseInput;
  teaching: ReadonlyMap<string, string>;
}): Set<string> {
  const bySkill = Map.groupBy(input.lessons, (lesson) => teaching.get(lesson.lessonId));

  const done = input.items.reduce(
    (counts, item) =>
      item.kind === "lesson" && item.lessonId && item.skillId && item.status === "done"
        ? counts.set(item.skillId, (counts.get(item.skillId) ?? 0) + 1)
        : counts,
    new Map<string, number>(),
  );

  return new Set(
    input.graph.skills.flatMap((skill) => {
      const finished = done.get(skill.skillId) ?? 0;
      const lessons = listLessonMinutes({ own: bySkill.get(skill.skillId) ?? [], skill }).length;

      return finished > 0 && finished >= lessons ? [skill.skillId] : [];
    }),
  );
}

function findBaseDepths(input: BaseInput) {
  const { graph } = input;
  const skipped = new Set(input.settings.skippedAreas);
  const settled = getSettledSkillIds(input);
  const asked = getWorth(input);
  const followsNotice = weighsTopics(input);
  const studied = graph.skills.filter((skill) => !skipped.has(getSkillArea(skill)));

  const finished = listFinished({
    input,
    teaching: assignLessonSkills({ lessons: input.lessons, skills: studied }),
  });

  const kept = studied.filter((skill) => !finished.has(skill.skillId));
  const studiedCores = listStudiedCores(input);

  const skillIds = graph.skills.map((skill) => skill.skillId);
  const keptIds = kept.map((skill) => skill.skillId);
  const teaching = assignLessonSkills({ lessons: input.lessons, skills: kept });
  const lessons = Map.groupBy(input.lessons, (lesson) => teaching.get(lesson.lessonId));

  const builtOn = listBuiltOn({
    outcomes: listOutcomes(graph),
    prerequisites: keepTeachingOrder({ prerequisites: input.prerequisites, skillIds }),
    settled,
    skillIds: keptIds,
  });

  const byId = new Map(graph.skills.map((skill) => [skill.skillId, skill]));

  return kept.flatMap((skill) => {
    const neededBy = (builtOn.get(skill.skillId) ?? [])
      .filter((id) => asked(id) > asked(skill.skillId))
      .toSorted((a, b) => asked(b) - asked(a));

    const foundation =
      followsNotice ||
      isFoundation({
        bands: input.bands ?? new Map(),
        levelFloor: input.levelFloor ?? null,
        neededBy,
        skillId: skill.skillId,
      });

    if (neededBy.length === 0 || skill.outcome || !foundation) {
      return [];
    }

    const minutes = listLessonMinutes({ own: lessons.get(skill.skillId) ?? [], skill });
    const core = getCoreLessons(minutes.length);
    const known = settled.has(skill.skillId);
    const done = studiedCores.has(skill.skillId);

    return [
      {
        area: getSkillArea(skill),
        choices: getOpenChoices({ depth: minutes.length > core, known, studied: done }),
        core,
        known,
        lessonMinutes: minutes,
        name: skill.name,
        neededFor: [
          ...new Set(
            neededBy.flatMap((id) => {
              const built = byId.get(id);
              return built?.topics?.length ? built.topics : [built?.name ?? ""];
            }),
          ),
        ].filter(Boolean),
        skillId: skill.skillId,
        studied: done,
      },
    ];
  });
}

export function findPathBases(input: BaseInput) {
  return findBaseDepths(input).map(({ core, lessonMinutes, ...base }) => ({
    ...base,
    lessons: { deep: lessonMinutes.length, essential: core, quick: 1 },
  }));
}

export function getBaseChoices({
  bases,
  choices,
}: {
  bases: readonly Pick<PlanBase, "choices" | "known" | "skillId">[];
  choices: readonly StoredBaseChoice[];
}): Map<string, BaseChoice> {
  const stored = new Map(choices.map((entry) => [entry.skillId, entry.choice]));

  return new Map(
    bases
      .filter((base) => !base.known)
      .map((base) => {
        const choice = stored.get(base.skillId);
        return [base.skillId, choice && base.choices.includes(choice) ? choice : "essential"];
      }),
  );
}

/** A base whose core the learner studied is open only to what it still has: no quick lesson or skip. */
export function asksClosedBaseChoice({
  bases,
  operations,
}: {
  bases: readonly Pick<PlanBase, "choices" | "skillId">[];
  operations: readonly PlanOperation[];
}): boolean {
  const open = new Map(bases.map((base) => [base.skillId, base.choices]));

  return operations.some(
    (operation) =>
      operation.kind === "setBaseChoices" &&
      operation.choices.some(
        (entry) => open.has(entry.skillId) && !open.get(entry.skillId)?.includes(entry.choice),
      ),
  );
}
