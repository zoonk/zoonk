"use client";

import { useExtracted } from "next-intl";
import { QuestionSecondAction } from "../_components/question-actions";
import { TaskActions } from "../_components/task-layout";
import { useMicrophoneOffWords } from "../language/conversation/call-intro-footer";
import { useRefusalCopy } from "../language/conversation/call-refusal-copy";
import { type DroppedCall } from "../language/conversation/dropped-call";
import { type LiveCall } from "../language/conversation/use-live-call";
import { TaskMainButton } from "../shell/task-frame";

type StoppedReason = DroppedCall["reason"] | "connect" | "silent";

export function useStoppedWords({
  call,
  name,
  reason,
}: {
  call: LiveCall;
  name: string;
  reason: StoppedReason;
}): { text: string; title: string } {
  const t = useExtracted();
  const refusals = useRefusalCopy();

  const microphone = useMicrophoneOffWords({
    canType: false,
    name,
    problem: call.microphoneProblem ?? "blocked",
  });

  if (reason === "microphone") {
    return microphone;
  }

  if (reason === "callInProgress") {
    return refusals.callInProgress;
  }

  if (reason === "callsPaused") {
    return {
      text: t({
        description:
          "Under “Calls are paused”, in a speaking test: a problem on our side, and the test waits for its call.",
        message: "What you did is saved. Come back any time to finish it.",
      }),
      title: refusals.callsPaused.title,
    };
  }

  if (reason === "ended") {
    return {
      text: t({
        description: "Under “Your call time is up”, in a speaking test whose call can't go on.",
        message: "What you said so far counts.",
      }),
      title: t({
        description: "In a speaking test, once the minutes its call had are used.",
        message: "Your call time is up",
      }),
    };
  }

  if (reason === "silent") {
    return {
      text: t({
        description:
          "Under “We didn’t hear you”, after a speaking test's call in which nothing was said.",
        message: "Check your microphone, then call again.",
      }),
      title: t("We didn’t hear you"),
    };
  }

  return {
    text: t({
      description:
        "After a speaking test's call dropped. The time they already talked isn't given back or lost.",
      message: "Call again to go on from where you were.",
    }),
    title: reason === "connect" ? t("The call didn’t connect") : t("The call dropped"),
  };
}

export function toStoppedReason(call: LiveCall, dropped: DroppedCall | null): StoppedReason {
  if (dropped) {
    return dropped.reason;
  }

  return call.error === "callInProgress" || call.error === "callsPaused" || call.error === "ended"
    ? call.error
    : "connect";
}

export function StoppedActions({
  canFinish,
  onCall,
  onFinish,
  reason,
}: {
  canFinish: boolean;
  onCall: () => void;
  onFinish: () => void;
  reason: StoppedReason;
}) {
  const t = useExtracted();

  if (reason === "ended") {
    return (
      <TaskActions>
        <TaskMainButton onClick={onFinish}>{t("Continue")}</TaskMainButton>
      </TaskActions>
    );
  }

  return (
    <TaskActions
      secondary={
        canFinish && (
          <QuestionSecondAction onClick={onFinish}>
            {t({
              description:
                "After a speaking test's call dropped: hands in what was said so far instead of calling again. A button.",
              message: "Finish here",
            })}
          </QuestionSecondAction>
        )
      }
    >
      <TaskMainButton asks="microphone" onClick={onCall}>
        {t("Call again")}
      </TaskMainButton>
    </TaskActions>
  );
}
