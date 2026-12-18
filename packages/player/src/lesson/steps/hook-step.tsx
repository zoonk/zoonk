"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { DicesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerChoiceScene, PlayerChoiceScenePrompt } from "../../components/player-choice-scene";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonChoiceOptions } from "../_components/lesson-choice-options";
import { LessonStepPicture, useIsRequiredPictureDrawing } from "../_components/lesson-pictures";
import { LessonQuestionSupport } from "../_components/lesson-question-support";
import { LessonBody, LessonContext, LessonQuestion } from "../_components/lesson-step-text";
import { OpeningMap } from "../_components/opening-map";
import { ScreenSupport } from "../_components/screen-support";
import { splitQuestionData } from "../_utils/lesson-aside";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { LastMoveMark, useLastMoveId } from "./last-move";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

function HookGuess({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<StepOf<"hook">>) {
  const t = useExtracted();
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);

  if (step.content.variant !== "guess") {
    return null;
  }

  const selectedId = answer?.kind === "hook" ? answer.optionId : null;
  const { data, question } = splitQuestionData(step.content.question);

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <Eyebrow icon={<DicesIcon aria-hidden="true" />}>
          {t({
            description:
              "Chip above the lesson's guess, which the learner answers after the opening scene and the first explanation. Guesses are never scored.",
            message: "Just a guess, it doesn’t count",
          })}
        </Eyebrow>
        <ScreenSupport>
          <LessonStepPicture asks priority step={step} />
          <LessonVisual compact visual={step.content.visual} />
          <LessonContext>{data ?? undefined}</LessonContext>
        </ScreenSupport>
        <LessonQuestion>{question}</LessonQuestion>
      </PlayerChoiceScenePrompt>

      <LessonChoiceOptions
        result={result}
        isGuess
        isLocked={isLocked || isRequiredPictureDrawing}
        onSelect={(optionId) => onAnswer(optionId ? { kind: "hook", optionId } : null)}
        options={step.content.options}
        selectedId={selectedId}
      />
    </PlayerChoiceScene>
  );
}

/**
 * A situation's decision: the instruction is the title, the case is its context, and a move is
 * never right or wrong. On a way back, the learner's last move carries its mark.
 */
function HookDecision({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<StepOf<"hook">>) {
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const lastMoveId = useLastMoveId(step);

  if (step.content.variant !== "guess") {
    return null;
  }

  const selectedId = answer?.kind === "hook" ? answer.optionId : null;
  const { data, question } = splitQuestionData(step.content.question);
  const beside = Boolean(step.content.context?.trim());

  const support = (
    <LessonQuestionSupport context={step.content.context} data={data} visual={step.content.visual}>
      <LessonStepPicture asks priority step={step} />
    </LessonQuestionSupport>
  );

  return (
    <PlayerChoiceScene>
      <QuestionPages support={beside && support}>
        <PlayerChoiceScenePrompt>
          {!beside && support}
          <LessonQuestion>{question}</LessonQuestion>
        </PlayerChoiceScenePrompt>

        <LessonChoiceOptions
          isLocked={isLocked || isRequiredPictureDrawing}
          onSelect={(optionId) => onAnswer(optionId ? { kind: "hook", optionId } : null)}
          options={step.content.options}
          result={result}
          selectedId={selectedId}
          tags={lastMoveId ? { [lastMoveId]: <LastMoveMark /> } : undefined}
          unscored
        />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}

function HookScene({ step }: LessonStepViewProps<StepOf<"hook">>) {
  const { lesson } = useLessonPlayerConfig();

  if (step.content.variant !== "text") {
    return null;
  }

  return (
    <PlayerReadScene className="gap-5 sm:gap-6">
      <LessonBody>{step.content.text}</LessonBody>
      <LessonStepPicture className="order-first" hero priority step={step} />
      <LessonVisual visual={step.content.visual} />
      {lesson.summary && <OpeningMap ideas={lesson.summary.ideas} />}
    </PlayerReadScene>
  );
}

export function HookStepView(props: LessonStepViewProps<StepOf<"hook">>) {
  const { content } = props.step;

  if (content.variant !== "guess") {
    return <HookScene {...props} />;
  }

  return content.situation ? <HookDecision {...props} /> : <HookGuess {...props} />;
}
