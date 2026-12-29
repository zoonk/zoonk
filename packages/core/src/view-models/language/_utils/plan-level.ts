import "server-only";
import { parseCefrScore } from "@zoonk/utils/cefr";
import {
  getPlanLevelLabel,
  groupLevelItems,
  pickHigherLevel,
} from "../../../language/levels/plan-levels";
import { readSavedPlan } from "../../../learner/facts/saved-plan";
import { getSkillLevelRows, toIdKey } from "../../../library/_utils/shared-rows";
import { parsePlanSettings } from "../../../plans/path/plan-state";
import { type LanguageProgressView } from "../language-view-contract";
import { readLessonSkills } from "./lesson-skills";

type PlanLevel = LanguageProgressView["level"];
type LevelTarget = LanguageProgressView["target"];

/** "B2 → B1+" reads just "B2": the goal shows beside the level only while the plan is below it. */
function toPlanLevel({
  label,
  target,
}: {
  label: string;
  target: LevelTarget;
}): NonNullable<PlanLevel> {
  const score = parseCefrScore(label);
  const below = target !== null && score !== null && score < target.score;

  return { label, target: below ? target.label : null };
}

/** GET-only, after ownership authorization. Null while the plan has no lessons. */
export async function readPlanLevel({
  goalId,
  target,
  userId,
}: {
  goalId: string;
  target: LevelTarget;
  userId: string;
}): Promise<PlanLevel> {
  const plan = await readSavedPlan(userId, goalId);

  if (!plan) {
    return null;
  }

  const lessons = await readLessonSkills(plan);

  const skills = await getSkillLevelRows(
    toIdKey([
      ...lessons.flatMap((lesson) => lesson.skillIds),
      ...plan.items.map((item) => (item.kind === "lesson" ? item.skillId : null)),
    ]),
  );

  const label = getPlanLevelLabel(
    groupLevelItems({
      items: plan.items,
      scope: { lessons },
      skills: new Map(skills.map((skill) => [skill.id, skill])),
    }),
  );

  const shown = label && pickHigherLevel(label, parsePlanSettings(plan.settings).levelReached);

  return shown ? toPlanLevel({ label: shown, target }) : null;
}
