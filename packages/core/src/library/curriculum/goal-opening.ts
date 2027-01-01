import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { generateGoalOpening } from "@zoonk/ai/tasks/curriculum/goal-opening";
import { db, foundRow } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readGoalStartBand } from "../../goals/find-opening";
import { findBandStart, withLibraryBand } from "../../goals/goal-opening";
import { findCourseByTitle } from "../identity/kinds/course-identity";
import { isPrivateScope } from "../private-to";
import {
  type CurriculumAnalytics,
  type CurriculumScope,
  getGraphCourseScope,
  getScopeModel,
} from "./curriculum-scope";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";
import { type GoalOpeningSkill, goalOpeningSkillSchema } from "./opening-graph";
import { toScopedGraphPrompt } from "./shared-graph-prompt";

/**
 * A bounded ask, a product or the learner's own material opens on its own first step, not the
 * subject's. A language always opens where its band does.
 */
function startsSubject(prompt: ReturnType<typeof toScopedGraphPrompt>): boolean {
  return (
    prompt.goalKind === "language" ||
    (!prompt.hasMaterial && !prompt.product && !buildsBoundedPath({ ...prompt, goalKind: "learn" }))
  );
}

export async function findReusableGoalOpening({
  inputs,
  scope,
}: {
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}) {
  const prompt = toScopedGraphPrompt({ inputs, scope });

  if (!startsSubject(prompt)) {
    return null;
  }

  const goal = await db.query.goals.findFirst({
    columns: { openingSkill: true },
    where: { id: inputs.goal.id },
    with: { primaryCourse: { columns: { country: true, format: true, id: true, title: true } } },
  });

  const source = goal?.primaryCourse;
  const opening = goalOpeningSkillSchema.safeParse(goal?.openingSkill);

  if (!source || !opening.success || opening.data.course.id !== source.id) {
    return null;
  }

  const course = {
    ...opening.data.course,
    countrySpecific: Boolean(source.country) || opening.data.course.countrySpecific,
    practitioner: scope.audience === "practitioner",
    title: source.title,
  };

  const matching = await findCourseByTitle({
    ...getGraphCourseScope({ course, scope }),
    format: source.format,
    title: source.title,
  });

  if (matching?.format !== source.format) {
    return null;
  }

  const { skill } = await withLibraryBand({
    courseLevel: prompt.courseLevel,
    opening: opening.data,
  });

  return findBandStart({
    opening: { course: { ...course, id: matching.id }, skill },
    userId: inputs.goal.userId,
  });
}

/**
 * Internal workflow bridge: a fresh opening starts in the band a reused one would. A language's
 * was written for the band the learner starts in.
 */
export function withGoalOpeningBand({
  inputs,
  opening,
  scope,
}: {
  inputs: GoalCurriculumInputs;
  opening: GoalOpeningSkill;
  scope: CurriculumScope;
}): Promise<GoalOpeningSkill> {
  const courseLevel =
    inputs.goal.kind === "language"
      ? opening.skill.level
      : toScopedGraphPrompt({ inputs, scope }).courseLevel;

  return withLibraryBand({ courseLevel, opening });
}

async function readLanguageOpening(goalId: string) {
  const goal = foundRow(
    await db.query.goals.findFirst({
      columns: { details: true, kind: true, targetLanguage: true, userId: true },
      where: { id: goalId },
    }),
  );

  if (!goal.targetLanguage) {
    throw new Error("A language goal's opening needs the language it teaches.");
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const courseLevel = await readGoalStartBand({ details, goal });

  return { courseLevel, goalKind: "language", targetLanguage: goal.targetLanguage } as const;
}

/**
 * Internal workflow bridge: the inputs and scope are the ones the goal's skill graph reads, so a
 * shared opening gets only the goal's general form, never the learner's words. Its course teaches
 * the goal's own subject, so it's written for the goal's audience.
 */
export async function writeGoalOpening({
  analytics,
  inputs,
  scope,
}: {
  analytics?: CurriculumAnalytics;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}) {
  const prompt = toScopedGraphPrompt({ inputs, scope });

  const kind =
    inputs.goal.kind === "language"
      ? await readLanguageOpening(inputs.goal.id)
      : ({ goalKind: "learn" } as const);

  const { data, provenance } = await generateGoalOpening({
    ...prompt,
    ...kind,
    analytics,
    libraryInput: !isPrivateScope(scope),
    model: getScopeModel(scope),
    serviceTier: chooseServiceTier({ wait: "learner" }),
  });

  const practitioner = scope.audience === "practitioner";
  const courses = data.graph.courses.map((course) => ({ ...course, practitioner }));

  return {
    ...data,
    graph: { ...data.graph, courses },
    provenance,
    startsSubject: startsSubject(prompt),
  };
}
