"use client";

import { PlayerReadScene } from "../../../components/player-read-scene";
import { type ChallengeScreen } from "../../_utils/challenge-progress";
import { type StepOf } from "../lesson-step-view-props";
import { ChallengeMessages, ChallengePickView, ChallengeTimeJump } from "./challenge-parts";
import { type ChallengeNames } from "./use-challenge-names";

type ChallengeContent = StepOf<"challenge">["content"];

export function ChallengeResult({
  content,
  names,
  screen,
}: {
  content: ChallengeContent;
  names: ChallengeNames;
  screen: Extract<ChallengeScreen, { stage: "result" }>;
}) {
  const { fill } = names;
  const { choice } = screen.step;

  return (
    <PlayerReadScene className="items-stretch gap-5 sm:gap-6">
      <div className="flex flex-col">
        <ChallengePickView fill={fill} pick={screen.step} />
      </div>

      {choice.timeJump && <ChallengeTimeJump fill={fill} jump={choice.timeJump} />}
      <ChallengeMessages messages={choice.replies} names={names} slots={content.team} />
    </PlayerReadScene>
  );
}
