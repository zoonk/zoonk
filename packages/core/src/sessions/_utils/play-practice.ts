import "server-only";
import { type Goal } from "@zoonk/db";
import { type PathFacts } from "../../stops/_utils/path-facts";
import { getPlanInstrument } from "../../stops/_utils/plan-instrument";
import { buildPlayPractice, toPlayPayload } from "../../stops/_utils/play-sets";
import { type StopBlockData } from "../../stops/_utils/stop-block-plan";
import { type PracticeTarget } from "./targeted-practice";

export type PlayPractice = { block: StopBlockData | null };

/** What an instrument's practice plays in place of questions; null for every other plan. */
export async function planPlayPractice({
  facts,
  goal,
  target: { areaId, refresh, skillIds, title },
}: {
  facts: PathFacts;
  goal: Goal;
  target: Pick<PracticeTarget, "areaId" | "refresh" | "skillIds" | "title">;
}): Promise<PlayPractice | null> {
  const instrument = getPlanInstrument(facts);

  if (!instrument) {
    return null;
  }

  const set = await buildPlayPractice({ goal, instrument, skillIds });

  return {
    block: set && {
      canDo: null,
      estimatedMinutes: set.minutes,
      kind: "practice",
      lessonId: null,
      payload: { ...toPlayPayload(set), areaId, refresh, title },
    },
  };
}
