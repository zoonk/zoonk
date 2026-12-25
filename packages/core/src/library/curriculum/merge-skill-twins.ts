import "server-only";
import { findTwinCandidates, mergeSkillTwins } from "@zoonk/ai/tasks/curriculum/_utils/skill-twins";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { type LibraryIdentityItem } from "@zoonk/ai/tasks/identity/library-identity-subject";
import {
  type CurriculumAnalytics,
  type CurriculumScope,
  getGraphCourseScope,
} from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

type GraphSkill = GoalSkillGraph["skills"][number];

/** A skill that may repeat one of its earlier siblings in other words. */
export type TwinQuestion = { siblings: GraphSkill[]; skill: GraphSkill };

/** A skill's key and the key of the earlier skill it repeats. */
export type SkillTwin = readonly [string, string];

function toIdentityItem({
  scope,
  skill,
}: {
  scope: CurriculumScope;
  skill: GraphSkill;
}): LibraryIdentityItem {
  return {
    courses: [skill.area],
    description: skill.description,
    targetLanguage: scope.targetLanguage,
    title: skill.name,
  };
}

function listCandidates({
  graph,
  newKeys,
}: {
  graph: GoalSkillGraph;
  newKeys?: readonly string[];
}): TwinQuestion[] {
  const candidates = findTwinCandidates(graph.skills);

  if (!newKeys) {
    return candidates;
  }

  const isNew = (skill: GraphSkill) => newKeys.includes(skill.key);

  return candidates.flatMap(({ siblings, skill }) =>
    isNew(skill) ? [{ siblings: siblings.filter((sibling) => isNew(sibling)), skill }] : [],
  );
}

/** A private graph has none: its skills never reach the shared decision. */
export function listTwinQuestions({
  graph,
  newKeys,
  scope,
}: {
  graph: GoalSkillGraph;
  newKeys?: readonly string[];
  scope: CurriculumScope;
}): TwinQuestion[] {
  if (scope.ownerId) {
    return [];
  }

  const scopeOf = (skill: GraphSkill) => {
    const course = graph.courses.find((candidate) => candidate.key === skill.course);
    return getGraphCourseScope({ course, scope });
  };

  return listCandidates({ graph, newKeys }).flatMap(({ siblings, skill }) => {
    const { audience, country } = scopeOf(skill);

    const comparable = siblings.filter((sibling) => {
      const candidate = scopeOf(sibling);
      return candidate.audience === audience && candidate.country === country;
    });

    return comparable.length > 0 ? [{ siblings: comparable, skill }] : [];
  });
}

/** One model call. A failed one throws, so its workflow step tries again. */
export async function findSkillTwin({
  analytics,
  question: { siblings, skill },
  scope,
}: {
  analytics?: CurriculumAnalytics;
  question: TwinQuestion;
  scope: CurriculumScope;
}): Promise<SkillTwin | null> {
  const { match } = await decideLibraryIdentity({
    analytics,
    candidates: siblings.map((sibling) => ({
      id: sibling.key,
      item: toIdentityItem({ scope, skill: sibling }),
    })),
    subject: {
      goal: scope.generalGoal,
      item: toIdentityItem({ scope, skill }),
      kind: "skill",
      language: scope.language,
    },
  });

  const twin = siblings.find((sibling) => sibling.key === match?.id);
  return twin ? [skill.key, twin.key] : null;
}

export function mergeGraphSkillTwins({
  graph,
  twins,
}: {
  graph: GoalSkillGraph;
  twins: readonly SkillTwin[];
}): GoalSkillGraph {
  return mergeSkillTwins({ graph, twins: new Map(twins) });
}
