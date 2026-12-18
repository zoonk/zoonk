"use client";

import { PlayerReadScene } from "../../../components/player-read-scene";
import { LessonBody } from "../../_components/lesson-step-text";
import { type ChallengeScreen } from "../../_utils/challenge-progress";
import { ChallengePanels } from "./challenge-parts";
import { type ChallengeNames } from "./use-challenge-names";

export function ChallengeEnding({
  names,
  screen,
}: {
  names: ChallengeNames;
  screen: Extract<ChallengeScreen, { stage: "ending" }>;
}) {
  return (
    <PlayerReadScene className="items-stretch gap-5 sm:gap-6">
      <ChallengePanels fill={names.fill} panels={screen.panels} />

      <div data-slot="challenge-ending">
        <LessonBody>{names.fill(screen.walk.ending.outcome)}</LessonBody>
      </div>
    </PlayerReadScene>
  );
}
