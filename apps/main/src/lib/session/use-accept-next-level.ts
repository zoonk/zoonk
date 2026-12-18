"use client";

import {
  changePlanAction,
  continueNextLevelAction,
} from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { type NextLevel } from "@zoonk/learn/session/story/story-next-level";
import { useCallback } from "react";
import { answerHere, openingHere } from "./tap-answer";

async function accept(
  offer: NextLevel,
  hear: ReturnType<typeof useHearMissions>,
): Promise<boolean> {
  if (offer.kind === "level") {
    return continueNextLevelAction(offer.goalId);
  }

  const reply = await hear(changePlanAction(offer.goalId, [{ aim: offer.to, kind: "setAim" }]));

  return reply?.status === "applied";
}

/**
 * Goes on from a finished goal: its next level is a new goal, and a language's is the same goal with
 * a higher aim. Either opens on Today. Resolves to false only for a failure to show.
 */
export function useAcceptNextLevel() {
  const router = useRouter();
  const hear = useHearMissions();

  return useCallback(
    async (offer: NextLevel): Promise<boolean> => {
      const answered = await answerHere(noteAppWrite(accept(offer, hear)), openingHere());

      if (typeof answered === "string") {
        return answered === "left";
      }

      if (answered.answer) {
        router.push("/today");
        router.refresh();
      }

      return answered.answer;
    },
    [hear, router],
  );
}
