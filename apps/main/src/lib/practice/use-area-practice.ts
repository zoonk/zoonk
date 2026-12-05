"use client";

import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { useGoToStudyDestination } from "@/lib/session/use-study-navigation";
import { type AreaPracticeOutcome } from "@zoonk/learn/chapter/chapter-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { practiceAreaAction } from "./practice-area-action";

/** Practice a chapter's or a unit's skills now, opening the block it adds. */
export function useAreaPractice() {
  const go = useGoToStudyDestination();

  return async function practice({
    areaId,
    goalId,
  }: {
    areaId: string;
    goalId: string;
  }): Promise<AreaPracticeOutcome> {
    const here = openingHere();

    const practiced = await answerHere(
      practiceAreaAction(goalId, { areaId, timeZone: getLocalTimeZone() }),
      here,
    );

    if (typeof practiced === "string") {
      return practiced === "left" ? "started" : "failed";
    }

    const { answer } = practiced;

    if (answer.outcome === "started") {
      await go(answer.destination, { here });
    }

    return answer.outcome;
  };
}
