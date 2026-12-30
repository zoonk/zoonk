import { type CefrLevel, clampCefrScore } from "@zoonk/utils/cefr";
import { A2_START, getPlanningStart } from "../../aims/language-aims";
import { getBand, getLevelTestAssessment } from "../level-test-rules";
import { getMean } from "./level-test-posterior";

const HALF_STEP = 0.5;

/**
 * The band a test starts the plan from; null when it finished no skill. The skills it finished
 * place the plan. When one went unfinished, such as listening put off, the answers can still place
 * the learner below the level they said, but never above it.
 */
export function getLevelTestPlanningStart({
  input,
  isConversational = false,
  skipped,
  stated,
}: {
  input: Parameters<typeof getLevelTestAssessment>[0];
  /** They said they hold a simple conversation. */
  isConversational?: boolean;
  skipped: CefrLevel | undefined;
  /** The level the learner said, as the test read it; null when they said none. */
  stated: number | null;
}) {
  const assessment = getLevelTestAssessment(input);
  const finished = assessment.filter(({ complete }) => complete);

  const ranked = finished
    .map(({ posterior, skill, unknownStreak }) => ({
      mean: unknownStreak ? 0 : getMean(posterior),
      skill,
    }))
    .toSorted((a, b) => a.mean - b.mean);

  const [lowest, next] = ranked;

  if (!lowest) {
    return { planningStart: null };
  }

  const { mean } = lowest;

  // The posterior estimates the level being studied. A supported statement names a level reached.
  const reached = Math.max(0, mean - 1);
  const claimed = stated === null ? 0 : getClaimedLevel({ finished, reached, stated });
  const placed = getPlanningStart(Math.max(reached, claimed, skipped ? getBand(skipped) : 0));

  // Only answers that miss A1 itself send them back to the greetings.
  const start = isConversational && clampCefrScore(mean) > 0 ? Math.max(placed, A2_START) : placed;

  const planningStart =
    finished.length === assessment.length || stated === null
      ? start
      : Math.min(start, getPlanningStart(stated));

  return { planningStart, startingSkill: next?.mean === mean ? undefined : lowest.skill };
}

function getClaimedLevel({
  finished,
  reached,
  stated,
}: {
  finished: ReturnType<typeof getLevelTestAssessment>;
  reached: number;
  stated: number;
}) {
  const statedLevel = Math.floor(stated);

  const corroborated = finished.every(
    ({ scored }) =>
      scored.some(({ band, correct }) => band >= statedLevel && correct === true) &&
      scored.every(({ band, correct }) => band > statedLevel || correct === true),
  );

  return corroborated ? stated : Math.min(stated - 1, reached + HALF_STEP);
}
