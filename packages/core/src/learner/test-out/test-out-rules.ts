import { type TestEventContext } from "../../analytics/test-event-catalog";
import { LOW_GUESS_ANSWERS_TO_SKIP } from "../_utils/placement-guess-rate";
import { type OwnAnswer, isSkillConfirmed } from "../_utils/skill-claims";

export const TEST_OUT_QUESTIONS_PER_SKILL = 1 + LOW_GUESS_ANSWERS_TO_SKIP;

const MAX_SAMPLED_SKILLS = 8;

export function pickTestOutSkills<TSkill>(skills: readonly TSkill[]): TSkill[] {
  if (skills.length <= MAX_SAMPLED_SKILLS) {
    return [...skills];
  }

  const step = skills.length / MAX_SAMPLED_SKILLS;

  return Array.from(
    { length: MAX_SAMPLED_SKILLS },
    (_, index) => skills[Math.floor(index * step)],
  ).filter((skill) => skill !== undefined);
}

/** Each topic asked about is known on its own; the test passes when every one is. */
export function scoreTestOut({
  results,
  skillIds,
}: {
  results: readonly (OwnAnswer & { skillId: string })[];
  skillIds: readonly string[];
}) {
  const bySkill = Map.groupBy(results, (result) => result.skillId);

  const knownSkillIds = skillIds.filter((skillId) =>
    isSkillConfirmed({ answers: bySkill.get(skillId) ?? [] }),
  );

  return {
    correct: results.filter((result) => result.isCorrect).length,
    knownSkillIds,
    passed: skillIds.length > 0 && knownSkillIds.length === skillIds.length,
    total: results.length,
  };
}

/** A level needs separate evidence from reading and listening, even on the same topic. */
export function scoreLevelTestOut(
  results: readonly (OwnAnswer & { listening: boolean; skillId: string })[],
) {
  const byModality = Map.groupBy(results, ({ listening }) => listening);

  const passed = [false, true].every((listening) =>
    isSkillConfirmed({ answers: byModality.get(listening) ?? [] }),
  );

  return {
    knownSkillIds: passed ? [...new Set(results.map(({ skillId }) => skillId))] : [],
    passed,
  };
}

export function testOutEventName(chapterId: string | null): TestEventContext["test"] {
  return chapterId ? "chapter_test_out" : "level_test_out";
}
