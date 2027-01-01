"use client";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { isLongReading } from "@zoonk/learn/_utils/fills-page";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { DicesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerChoiceScene, PlayerChoiceScenePrompt } from "../../components/player-choice-scene";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonChoiceOptions } from "../_components/lesson-choice-options";
import { LessonPictureOptions } from "../_components/lesson-picture-options";
import {
  LessonStepPicture,
  useHasStepPicture,
  useIsRequiredPictureDrawing,
  useShowsAskedPicture,
} from "../_components/lesson-pictures";
import { LessonBody, LessonContext, LessonQuestion } from "../_components/lesson-step-text";
import { OpeningMap } from "../_components/opening-map";
import { ScreenSupport } from "../_components/screen-support";
import { splitQuestionData } from "../_utils/lesson-aside";
import { DrawnOpeningView } from "../drawn/drawn-opening";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

function HookGuess({
  answer,
  isLocked,
  onAnswer,
  recap,
  result,
  step,
}: LessonStepViewProps<StepOf<"hook">>) {
  const t = useExtracted();
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const hasPicture = useHasStepPicture(step);
  const showsPicture = useShowsAskedPicture(step);
  const { companyScreens } = useLessonPlayerConfig();

  if (step.content.variant !== "guess") {
    return null;
  }

  const selectedId = answer?.kind === "hook" ? answer.optionId : null;
  const { data, question } = splitQuestionData(step.content.question);
  const hasSupport = [showsPicture, step.content.visual, data].some(Boolean);

  const choice = {
    isGuess: true,
    isLocked: isLocked || isRequiredPictureDrawing,
    onSelect: (optionId: string | null) => onAnswer(optionId ? { kind: "hook", optionId } : null),
    options: step.content.options,
    result,
    selectedId,
  };

  const chip = !companyScreens && (
    <Eyebrow icon={<DicesIcon aria-hidden="true" />}>
      {t({
        description:
          "Chip above the lesson's guess, which the learner answers after the opening scene and the first explanation. Guesses are never scored.",
        message: "Just a guess, it doesn’t count",
      })}
    </Eyebrow>
  );

  return (
    <PlayerChoiceScene>
      <QuestionPages
        fillsPage={
          hasPicture || Boolean(step.content.visual) || isLongReading(step.content.question)
        }
        question={
          question && (
            <PlayerChoiceScenePrompt>
              {!hasSupport && chip}
              {companyScreens && <companyScreens.Opening stepId={step.id} />}
              <LessonQuestion>{question}</LessonQuestion>
            </PlayerChoiceScenePrompt>
          )
        }
        recap={recap}
        support={
          hasSupport && (
            <PlayerChoiceScenePrompt>
              {chip}
              <ScreenSupport>
                <LessonStepPicture asks priority step={step} />
                <LessonVisual
                  compact
                  isPlain={companyScreens !== null}
                  visual={step.content.visual}
                />
                <LessonContext>{data ?? undefined}</LessonContext>
              </ScreenSupport>
            </PlayerChoiceScenePrompt>
          )
        }
      >
        {step.content.options.some((option) => option.picture) ? (
          <LessonPictureOptions {...choice} step={step} />
        ) : (
          <LessonChoiceOptions {...choice} />
        )}
      </QuestionPages>
    </PlayerChoiceScene>
  );
}

function HookScene({ step }: LessonStepViewProps<StepOf<"hook">>) {
  const { lesson } = useLessonPlayerConfig();
  const hasPicture = useHasStepPicture(step);

  if (step.content.variant !== "text") {
    return null;
  }

  if (step.content.drawn) {
    return <DrawnOpeningView drawn={step.content.drawn} text={step.content.text} />;
  }

  return (
    <PlayerReadScene className="gap-5 sm:gap-6">
      <QuestionPages
        fillsPage={hasPicture || Boolean(step.content.visual)}
        support={<LessonBody>{step.content.text}</LessonBody>}
      >
        <LessonStepPicture className="order-first" hero priority step={step} />
        <LessonVisual visual={step.content.visual} />
        {lesson.summary && <OpeningMap ideas={lesson.summary.ideas} />}
      </QuestionPages>
    </PlayerReadScene>
  );
}

export function HookStepView(props: LessonStepViewProps<StepOf<"hook">>) {
  return props.step.content.variant === "guess" ? (
    <HookGuess {...props} />
  ) : (
    <HookScene {...props} />
  );
}
