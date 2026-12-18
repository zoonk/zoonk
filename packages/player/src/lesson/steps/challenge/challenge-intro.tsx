"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { PlayerReadScene } from "../../../components/player-read-scene";
import { LessonQuestion } from "../../_components/lesson-step-text";
import { type StepOf } from "../lesson-step-view-props";
import { ChallengePanels } from "./challenge-parts";
import { type ChallengeNames } from "./use-challenge-names";

type ChallengeContent = StepOf<"challenge">["content"];

export function ChallengeIntro({
  content,
  names,
}: {
  content: ChallengeContent;
  names: ChallengeNames;
}) {
  const { fill } = names;

  return (
    <PlayerReadScene className="items-stretch gap-5 sm:gap-6">
      <div className="flex flex-col gap-3">
        <LessonQuestion>{fill(content.title)}</LessonQuestion>
        <p className="text-muted-foreground text-lg leading-relaxed">
          <LessonRichText text={fill(content.mission)} />
        </p>
      </div>

      <ChallengePanels fill={fill} panels={content.panels} />
    </PlayerReadScene>
  );
}
