"use client";

import { useListeningOption } from "../../components/use-listening-option";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonStepViewProps } from "../steps/lesson-step-view-props";
import { HeardScreen } from "./heard-screen";
import { type HeardStep } from "./heard-step";
import { useHeardVoice } from "./use-heard-voice";

/** The reason of what was picked, which is what a child hears after the check. */
function useReasonUrl({
  answer,
  isShown,
  step,
}: Pick<LessonStepViewProps<HeardStep>, "answer" | "step"> & { isShown: boolean }) {
  const picked = answer?.kind === "check" ? answer.optionId : null;
  return isShown && picked ? (step.voice?.options?.[picked]?.reasonAudioUrl ?? null) : null;
}

export function HeardStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<HeardStep>) {
  const { state } = useLessonPlayer();
  const cantListen = useListeningOption({ asksByEar: true });
  const isFixing = state.missedTry !== null && !(step.id in state.results);
  const judged = isFixing ? "fixing" : "checked";
  const verdict = result ? judged : null;
  const reasonUrl = useReasonUrl({ answer, isShown: verdict !== null, step });
  const opening = cantListen ? null : (step.voice?.audioUrl ?? null);

  const voice = useHeardVoice({
    opening,
    // One answered before is opened to be heard again, from its question.
    verdict: cantListen || state.reviewing ? null : reasonUrl,
  });

  const replay = () => voice.say((state.reviewing ? null : reasonUrl) ?? opening);

  return (
    <HeardScreen
      image={step.image}
      isLocked={isLocked}
      onPick={({ id }) => {
        onAnswer({ kind: "check", optionId: id });

        if (!cantListen) {
          voice.say(step.voice?.options?.[id]?.audioUrl ?? null);
        }
      }}
      onReplay={cantListen ? null : replay}
      pickedId={answer?.kind === "check" ? answer.optionId : null}
      showsWords={cantListen || voice.hasFailed || !step.voice?.audioUrl}
      step={step}
      verdict={verdict}
      voice={voice}
    />
  );
}
