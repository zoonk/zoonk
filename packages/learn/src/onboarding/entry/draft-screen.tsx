"use client";

import { useEffect } from "react";
import { loadAfterSend, useAfterSendScreens } from "../load-after-send";
import { type DraftStepProps } from "./draft-read";
import { SendingGoal, UnderstandingWait } from "./understanding-wait";

export function DraftScreen({
  draft,
  draftActions,
  sentAt,
  ...props
}: DraftStepProps & { sentAt?: number }) {
  const { failed, screens } = useAfterSendScreens();
  const read = draft.status === "understood" ? draft.understanding : null;
  // Back during the next question's reading opens the questions already answered.
  const earlier = props.turn === undefined ? undefined : draft.clarifications?.[props.turn];
  const understanding = earlier ?? read;
  const waitsForScreens = Boolean(understanding) && !screens;

  useEffect(() => {
    if (waitsForScreens) {
      void loadAfterSend();
    }
  }, [waitsForScreens]);

  if (understanding && screens) {
    return (
      <screens.ReadDraft
        draft={draft}
        draftActions={draftActions}
        understanding={understanding}
        {...props}
      />
    );
  }

  if (understanding) {
    return (
      <SendingGoal
        goal={draft.prompt}
        retry={failed ? () => void loadAfterSend() : undefined}
        since={sentAt}
      />
    );
  }

  return (
    <UnderstandingWait
      draft={draft}
      isRetrying={draftActions.isRetrying}
      limitError={draftActions.limit}
      onReady={() => void draftActions.loadRead()}
      onRestart={draftActions.restart}
      onRetry={draftActions.retry}
      readFailed={draftActions.readFailed}
      sentAt={sentAt}
      signUpHref={props.routes.signUp}
    />
  );
}
