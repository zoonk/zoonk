"use client";

import { useAudioPreload } from "../../use-audio-preload";
import { HeardScreen } from "./heard-screen";
import { type HeardStep, listHeardClips } from "./heard-step";
import { HeardClipsContext, useHeardVoice } from "./use-heard-voice";

type HeardBoard = {
  /** Whether the teacher showed which answer is right. */
  isShown: boolean;
  /** Says the screen again each time it changes. Null where nothing speaks, as beside a board that does. */
  turn: number | null;
};

const nothing = () => null;

function Screen({ isShown, step, turn }: HeardBoard & { step: HeardStep }) {
  const options = step.kind === "check" ? step.content.options : [];
  const answer = (isShown && options.find(({ isCorrect }) => isCorrect)) || null;
  const reasonUrl = answer && (step.voice?.options?.[answer.id]?.reasonAudioUrl ?? null);
  const isSilent = turn === null;

  const voice = useHeardVoice({
    // With its answer up, only why it's right is said.
    opening: isSilent || answer ? null : (step.voice?.audioUrl ?? null),
    verdict: isSilent ? null : reasonUrl,
  });

  return (
    <HeardScreen
      hasNumbers
      image={step.image}
      isLocked
      onPick={nothing}
      onReplay={null}
      pickedId={answer?.id ?? null}
      showsWords={voice.hasFailed}
      step={step}
      verdict={answer && "checked"}
      voice={voice}
    />
  );
}

/** A screen of a lesson for children who don't read yet, on the wall of a class with no devices. */
export function HeardBoardScreen(props: HeardBoard & { step: HeardStep }) {
  const sourceFor = useAudioPreload(listHeardClips([props.step]));

  return (
    <HeardClipsContext value={sourceFor}>
      <Screen {...props} key={props.turn} />
    </HeardClipsContext>
  );
}
