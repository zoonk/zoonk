import { findWritingFlaws } from "@zoonk/utils/text-flaws";
import { findOrphanSupport } from "./bounded-graph-checks";
import { type CourseLevel } from "./course-levels";
import { findPastCourseLevel } from "./past-course-level";
import { toSkillIdentityKey } from "./skill-name-keys";

export type CheckedGraphSkill = {
  area: string;
  description: string;
  key: string;
  level?: CourseLevel;
  libraryId?: string;
  name: string;
  outcome?: boolean;
  phase: number;
  prerequisites: readonly string[];
  subject?: string | null;
  /** A bounded goal's skill that exists only because another skill's lessons need it. */
  supporting?: boolean;
  /** Empty outside exams and beyond their notice. */
  topics: readonly string[];
};

type SkillGraphProblemCode =
  | "cycle"
  | "deepChain"
  | "emDash"
  | "markdown"
  | "nearDuplicate"
  | "offNoticeFirst"
  | "orphanSupport"
  | "pastCourseLevel"
  | "placeholder"
  | "textbookChain";

export type SkillGraphProblem = { code: SkillGraphProblemCode; keys: string[]; problem: string };

/**
 * A physics path from zero builds about ten deep; deeper means invented dependencies. An outcome
 * skill building on another (a career's case study, then its portfolio, résumé and applications)
 * isn't counted: a plan keeps outcome skills whole, so that link never costs a topic.
 */
const MAX_CHAIN = 12;

/**
 * A subject chained through more of its skills follows a textbook's order instead of hard
 * dependencies, and a plan short on time pays for every link.
 */
const MAX_CHAINED_SHARE = 0.75;
const MIN_CHAINED_SUBJECT = 6;

type Graph = ReadonlyMap<string, CheckedGraphSkill>;

type Follows = (skill: CheckedGraphSkill, prerequisite: CheckedGraphSkill) => boolean;

function findCycles(graph: Graph): SkillGraphProblem[] {
  const state = new Map<string, "visiting" | "done">();

  const visit = (key: string, path: readonly string[]): SkillGraphProblem[] => {
    state.set(key, "visiting");

    const found = (graph.get(key)?.prerequisites ?? []).flatMap((prerequisite) => {
      if (state.get(prerequisite) === "visiting") {
        const loop = [...path.slice(path.indexOf(prerequisite)), key, prerequisite];
        const names = loop.map((step) => graph.get(step)?.name ?? step);

        return [
          {
            code: "cycle" as const,
            keys: [...new Set(loop)],
            problem: `Prerequisites loop: ${names.join(" → ")}.`,
          },
        ];
      }

      return graph.has(prerequisite) && !state.has(prerequisite)
        ? visit(prerequisite, [...path, key])
        : [];
    });

    state.set(key, "done");
    return found;
  };

  return [...graph.keys()].flatMap((key) => (state.has(key) ? [] : visit(key, [])));
}

/** An edge that closes a cycle is skipped, so cycles are only reported once. */
function measureChains({
  follows,
  graph,
}: {
  follows: Follows;
  graph: Graph;
}): Map<string, number> {
  const depths = new Map<string, number>();
  const visiting = new Set<string>();

  const depth = (key: string): number => {
    const known = depths.get(key);
    const skill = graph.get(key);

    if (known !== undefined || !skill || visiting.has(key)) {
      return known ?? 0;
    }

    visiting.add(key);

    const deepest = skill.prerequisites.flatMap((prerequisite) => {
      const required = graph.get(prerequisite);
      return required && follows(skill, required) ? [depth(prerequisite)] : [];
    });

    visiting.delete(key);
    depths.set(key, 1 + Math.max(0, ...deepest));

    return depths.get(key) ?? 1;
  };

  [...graph.keys()].forEach((key) => depth(key));

  return depths;
}

function traceChain({
  depths,
  follows,
  graph,
  key,
}: {
  depths: ReadonlyMap<string, number>;
  follows: Follows;
  graph: Graph;
  key: string;
}): string[] {
  const depth = depths.get(key) ?? 1;
  const skill = graph.get(key);

  const deeper = skill?.prerequisites.find((prerequisite) => {
    const required = graph.get(prerequisite);
    return required && follows(skill, required) && depths.get(prerequisite) === depth - 1;
  });

  return deeper && depth > 1
    ? [key, ...traceChain({ depths, follows, graph, key: deeper })]
    : [key];
}

const buildsOn: Follows = (skill, prerequisite) => !(skill.outcome && prerequisite.outcome);

function findDeepChains(graph: Graph): SkillGraphProblem[] {
  const depths = measureChains({ follows: buildsOn, graph });
  const [deepest] = [...depths.entries()].toSorted((first, second) => second[1] - first[1]);

  return deepest && deepest[1] > MAX_CHAIN
    ? [
        {
          code: "deepChain",
          keys: traceChain({ depths, follows: buildsOn, graph, key: deepest[0] }),
          problem: `"${graph.get(deepest[0])?.name}" sits at the end of a chain of ${deepest[1]} prerequisites; list only what a skill can't be learned without (at most ${MAX_CHAIN} deep).`,
        },
      ]
    : [];
}

function findTextbookChains(graph: Graph): SkillGraphProblem[] {
  const depths = measureChains({
    follows: (skill, prerequisite) => skill.area === prerequisite.area,
    graph,
  });

  return [...Map.groupBy(graph.values(), (skill) => skill.area).entries()].flatMap(
    ([area, skills]) => {
      const longest = Math.max(...skills.map((skill) => depths.get(skill.key) ?? 1));

      return skills.length >= MIN_CHAINED_SUBJECT && longest / skills.length > MAX_CHAINED_SHARE
        ? [
            {
              code: "textbookChain" as const,
              keys: skills.map((skill) => skill.key),
              problem: `${area}: ${longest} of its ${skills.length} skills form one prerequisite chain, a textbook's order; a skill needs another only when its lessons can't be followed without it.`,
            },
          ]
        : [];
    },
  );
}

/**
 * The plan would teach what the exam doesn't ask before what it does, such as opening the Câmara's
 * IT on dozens of lessons of records formats.
 */
function findOffNoticeFirst(skills: readonly CheckedGraphSkill[]): SkillGraphProblem[] {
  return [...Map.groupBy(skills, (skill) => skill.area).entries()].flatMap(([area, inArea]) => {
    const [first] = inArea;
    const hasNotice = inArea.some((skill) => skill.topics.length > 0);

    return first && hasNotice && first.topics.length === 0
      ? [
          {
            code: "offNoticeFirst" as const,
            keys: [first.key],
            problem: `${area} opens on "${first.name}", which teaches none of the notice's topics; its notice topics come first.`,
          },
        ]
      : [];
  });
}

function findNearDuplicates(skills: readonly CheckedGraphSkill[]): SkillGraphProblem[] {
  const groups = Map.groupBy(skills, toSkillIdentityKey);

  return [...groups.values()].flatMap((group) =>
    group.length > 1
      ? [
          {
            code: "nearDuplicate" as const,
            keys: group.map((skill) => skill.key),
            problem: `${group.map((skill) => `"${skill.name}"`).join(" and ")} are one skill written twice; keep one.`,
          },
        ]
      : [],
  );
}

function findWritingProblems(skills: readonly CheckedGraphSkill[]): SkillGraphProblem[] {
  return skills.flatMap((skill) =>
    [skill.name, skill.description].flatMap((text) =>
      findWritingFlaws({ layout: "inline", text }).map(({ kind, problem }) => ({
        code: kind,
        keys: [skill.key],
        problem,
      })),
    ),
  );
}

/** `exam` is whether the graph follows an exam's notice; `courseLevel`, the one band it teaches. */
export function findSkillGraphProblems({
  courseLevel,
  exam,
  skills,
}: {
  courseLevel?: CourseLevel;
  exam: boolean;
  skills: readonly CheckedGraphSkill[];
}): SkillGraphProblem[] {
  const graph: Graph = new Map(skills.map((skill) => [skill.key, skill]));

  return [
    ...findCycles(graph),
    ...findOrphanSupport(skills),
    ...findDeepChains(graph),
    ...(exam ? findTextbookChains(graph) : []),
    ...(exam ? findOffNoticeFirst(skills) : []),
    ...findNearDuplicates(skills),
    ...findPastCourseLevel({ courseLevel, skills }),
    ...findWritingProblems(skills),
  ];
}
