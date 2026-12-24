"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { TaskActions } from "../_components/task-layout";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";
import { type MicrophoneProblem } from "../speech/use-voice-recorder";
import { useMicrophoneOffWords } from "./call-intro-footer";
import { CallOffMessage } from "./call-off-message";
import { useRefusalCopy } from "./call-refusal-copy";
import { type DroppedCall } from "./dropped-call";
import { type CallAudio, openTypedCallAudio } from "./use-call-microphone";

type Words = { text: ReactNode; title: string };

/** Titled by what stopped the call: only a lost connection "dropped". */
function useDroppedWords({
  microphoneProblem,
  name,
  reason,
  refusal,
}: {
  microphoneProblem: MicrophoneProblem | null;
  name: string;
  reason: DroppedCall["reason"];
  refusal: { body: ReactNode; title: string } | null;
}): { body: ReactNode; title: string } {
  const t = useExtracted();
  const copy = useRefusalCopy();
  const microphone = useMicrophoneOffWords({ name, problem: microphoneProblem ?? "blocked" });

  if (refusal) {
    return refusal;
  }

  const dropped = {
    text: t("Call again, or end the call to get feedback on what you said."),
    title: t("The call dropped"),
  };

  const getWords = (): Words => {
    if (reason === "callInProgress" || reason === "callsPaused" || reason === "ended") {
      return copy[reason];
    }

    return reason === "microphone" && microphoneProblem ? microphone : dropped;
  };

  const { text, title } = getWords();
  return { body: <p className="text-muted-foreground">{text}</p>, title };
}

function DroppedCallActions({
  onEnd,
  onRetry,
  onStart,
  retry,
}: {
  onEnd: () => void;
  onRetry: () => void;
  onStart: (audio: CallAudio | null) => void;
  retry: DroppedCall["retry"];
}) {
  const t = useExtracted();

  if (!retry) {
    return (
      <TaskActions>
        <TaskMainButton onClick={onEnd}>{t("Leave call")}</TaskMainButton>
      </TaskActions>
    );
  }

  const main = {
    callAgain: { label: t("Call again"), onClick: onRetry },
    microphone: { label: t("Type instead"), onClick: () => onStart(openTypedCallAudio()) },
  }[retry];

  return (
    <TaskActions
      secondary={
        <>
          <Button className="shrink-0" onClick={onEnd} size="lg" variant="outline">
            {t("Leave call")}
          </Button>
          {retry === "microphone" && (
            <Button className="shrink-0" onClick={() => onStart(null)} size="lg" variant="outline">
              {t("Try again")}
            </Button>
          )}
        </>
      }
      stackSecondary={retry === "microphone"}
    >
      <TaskMainButton onClick={main.onClick}>{main.label}</TaskMainButton>
    </TaskActions>
  );
}

/** A call that dropped can always be ended and saved, and called again when that can work. */
export function DroppedCallScreen({
  dropped,
  microphoneProblem,
  name,
  refusal,
  title,
  ...actions
}: {
  dropped: DroppedCall;
  microphoneProblem: MicrophoneProblem | null;
  name: string;
  onEnd: () => void;
  onRetry: () => void;
  onStart: (audio: CallAudio | null) => void;
  /** The product's own words, for a call its limit or its plan stopped (`limit`, `plusRequired`). */
  refusal: { body: ReactNode; title: string } | null;
  title: string;
}) {
  const words = useDroppedWords({ microphoneProblem, name, reason: dropped.reason, refusal });

  return (
    <TaskFrame
      exitHref={null}
      footer={<DroppedCallActions {...actions} retry={dropped.retry} />}
      headerTitle={title}
    >
      <CallOffMessage title={words.title}>{words.body}</CallOffMessage>
    </TaskFrame>
  );
}
