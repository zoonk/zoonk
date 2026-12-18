"use client";

import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { PlayerReadScene } from "../../../components/player-read-scene";
import { type ChallengeScreen } from "../../_utils/challenge-progress";
import { type ChallengeNames } from "./use-challenge-names";

export function ChallengeEnding({
  names,
  screen,
}: {
  names: ChallengeNames;
  screen: Extract<ChallengeScreen, { stage: "ending" }>;
}) {
  return (
    <PlayerReadScene className="items-stretch">
      <div data-slot="challenge-ending">
        <QuestionTitle text={names.fill(screen.walk.ending.outcome)} />
      </div>
    </PlayerReadScene>
  );
}
