import { type PlanBase, getBaseChoices } from "./plan-bases";
import {
  type BaseChoice,
  type PlanGraph,
  type PlanGraphSkill,
  type StoredBaseChoice,
} from "./plan-state";
import { type PlannerLesson, assignLessonSkills } from "./plan-units";
import { countCoreLessons } from "./studied-cores";
import { type TeachingInput } from "./teaching-queue";

type ChoiceBase = Pick<PlanBase, "choices" | "known" | "skillId">;

type ChoiceInput = Pick<
  TeachingInput,
  "graph" | "items" | "lessons" | "missedSkillIds" | "settings"
> & { bases?: readonly ChoiceBase[] };

export function getKeptBaseChoices(
  input: Pick<ChoiceInput, "missedSkillIds" | "settings">,
): StoredBaseChoice[] {
  const missed = input.missedSkillIds ?? new Set<string>();

  return input.settings.baseChoices.filter(
    (entry) => entry.choice !== "skip" || !missed.has(entry.skillId),
  );
}

function sizeBases({
  chosen,
  lessons,
  skills,
}: {
  chosen: ReadonlyMap<string, BaseChoice>;
  lessons: readonly PlannerLesson[];
  skills: readonly PlanGraphSkill[];
}): Map<string, { kept: ReadonlySet<string>; lessons: number }> {
  const teaching = assignLessonSkills({ lessons, skills });

  return new Map(
    skills.flatMap((skill) => {
      const choice = chosen.get(skill.skillId);

      if (!choice || choice === "deep") {
        return [];
      }

      const own = lessons.filter((lesson) => teaching.get(lesson.lessonId) === skill.skillId);
      const core = countCoreLessons({ outlined: own.length, skill });

      const size = {
        essential: { kept: own.slice(0, core).map((lesson) => lesson.lessonId), lessons: core },
        quick: { kept: [], lessons: skill.outlined && own.length === 0 ? 0 : 1 },
        skip: { kept: [], lessons: 0 },
      }[choice];

      return [[skill.skillId, { kept: new Set(size.kept), lessons: size.lessons }] as const];
    }),
  );
}

function applyBaseChoices({
  bases,
  choices,
  graph,
  lessons,
  quickLessons = new Map(),
}: {
  bases: readonly ChoiceBase[];
  choices: readonly StoredBaseChoice[];
  graph: PlanGraph;
  lessons: readonly PlannerLesson[];
  quickLessons?: ReadonlyMap<string, PlannerLesson>;
}): { graph: PlanGraph; lessons: PlannerLesson[] } {
  const chosen = getBaseChoices({ bases, choices });

  const sized = sizeBases({ chosen, lessons, skills: graph.skills });

  if (sized.size === 0) {
    return { graph, lessons: [...lessons] };
  }

  const quick = [...chosen].flatMap(([skillId, choice]) => {
    const lesson = choice === "quick" ? quickLessons.get(skillId) : undefined;
    return lesson ? [{ ...lesson, skillIds: [skillId] }] : [];
  });

  const keeps = (lessonId: string, skillId: string) => {
    const size = sized.get(skillId);
    return !size || size.kept.has(lessonId);
  };

  return {
    graph: {
      ...graph,
      skills: graph.skills.flatMap((skill) => {
        const size = sized.get(skill.skillId);

        if (!size) {
          return [skill];
        }

        return size.lessons > 0
          ? [
              {
                ...skill,
                lessons: size.lessons,
                ...(chosen.get(skill.skillId) === "quick" ? { outlined: false } : {}),
              },
            ]
          : [];
      }),
    },
    lessons: [
      ...lessons.map((lesson) => ({
        ...lesson,
        skillIds: lesson.skillIds.filter((skillId) => keeps(lesson.lessonId, skillId)),
      })),
      ...quick,
    ],
  };
}

type BaseInput = Pick<TeachingInput, "graph" | "lessons"> & {
  bases?: readonly ChoiceBase[];
  quickLessons?: ReadonlyMap<string, PlannerLesson>;
};

export function withBaseChoices<TInput extends BaseInput>({
  choices,
  input,
}: {
  choices: readonly StoredBaseChoice[];
  input: TInput;
}): TInput {
  return {
    ...input,
    ...applyBaseChoices({
      bases: input.bases ?? [],
      choices,
      graph: input.graph,
      lessons: input.lessons,
      quickLessons: input.quickLessons,
    }),
  };
}
