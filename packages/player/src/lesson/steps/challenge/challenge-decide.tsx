"use client";

import { type ChallengeStep } from "@zoonk/core/library/challenges/challenge-graph";
import { getChallengeChoiceVerdict } from "@zoonk/core/library/challenges/challenge-run";
import { AnswerFeelContext, useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../../components/player-choice-scene";
import { PlayerReadScene } from "../../../components/player-read-scene";
import { type ChallengeScreen } from "../../_utils/challenge-progress";
import { type StepOf } from "../lesson-step-view-props";
import { ChallengeMessages, ChallengePanels } from "./challenge-parts";
import { type ChallengeNames } from "./use-challenge-names";

type ChallengeContent = StepOf<"challenge">["content"];
type DecideScreen = Extract<ChallengeScreen, { stage: "decide" }>;

function useLockedPick(screen: DecideScreen): ChallengeStep | null {
  const { node } = screen.walk;
  const choice = node.choices.find((item) => item.id === screen.pendingChoiceId);
  return screen.locked && choice ? { choice, node } : null;
}

/** A pick shown again by Back keeps its mark still. */
function StillMarks({ children }: { children: React.ReactNode }) {
  const feel = useAnswerFeel();
  return <AnswerFeelContext value={{ ...feel, arrives: false }}>{children}</AnswerFeelContext>;
}

export function ChallengeDecide({
  content,
  isLocked,
  names,
  onPick,
  screen,
}: {
  content: ChallengeContent;
  isLocked: boolean;
  names: ChallengeNames;
  onPick: (choiceId: string | null) => void;
  screen: DecideScreen;
}) {
  const { fill } = names;
  const { node } = screen.walk;
  const locked = useLockedPick(screen);
  const verdict = locked ? getChallengeChoiceVerdict(locked.choice) : null;

  return (
    <PlayerReadScene className="items-stretch gap-5 sm:gap-6">
      <ChallengePanels dense fill={fill} panels={screen.panels} />
      <ChallengeMessages messages={node.messages} names={names} slots={content.team} />

      {node.visual && (
        <div data-slot="challenge-visual">
          <LessonVisual compact visual={node.visual} />
        </div>
      )}

      <div className="flex flex-col gap-4" data-slot="challenge-decision">
        <QuestionTitle text={fill(node.prompt)} />

        <StillMarks>
          <PlayerChoiceSceneOptions
            isChecked={locked !== null}
            // The options have no "almost" mark, so a fair pick shows the guess mark.
            isGuess={verdict === "almost"}
            isLocked={isLocked || screen.locked}
            onSelect={(id) => onPick(id === screen.pendingChoiceId ? null : id)}
            options={node.choices.map((choice) => ({
              content: (
                <PlayerChoiceSceneOptionText>
                  <LessonRichText text={fill(choice.text)} />
                </PlayerChoiceSceneOptionText>
              ),
              isCorrect: verdict === "correct" && choice.id === locked?.choice.id,
              key: choice.id,
            }))}
            selectedKey={screen.pendingChoiceId}
          />
        </StillMarks>
      </div>
    </PlayerReadScene>
  );
}
