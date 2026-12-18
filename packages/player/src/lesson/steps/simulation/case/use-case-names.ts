"use client";

import {
  fillChallengeNames,
  getChallengeNames,
} from "@zoonk/core/library/challenges/challenge-team";
import { type ChapterCaseTeamSlot } from "@zoonk/core/library/steps/contract/chapter-case-content";
import { useCallback, useMemo } from "react";
import { useLessonPlayerConfig } from "../../../lesson-player-context";

export function useCaseNames(slots: readonly ChapterCaseTeamSlot[]) {
  const { challengeTeam } = useLessonPlayerConfig();

  const names = useMemo(
    () => getChallengeNames({ slots, team: challengeTeam }),
    [challengeTeam, slots],
  );

  const fill = useCallback((text: string) => fillChallengeNames(text, names), [names]);

  return { fill, names };
}

export type CaseNames = ReturnType<typeof useCaseNames>;
