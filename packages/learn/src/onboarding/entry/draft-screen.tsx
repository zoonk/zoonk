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
  const screens = useAfterSendScreens();
  const understanding = draft.status === "understood" ? draft.understanding : null;
  const waitsForScreens = Boolean(understanding) && !screens;

  useEffect(() => {
    if (waitsForScreens) {
      void loadAfterSend().catch(() => null);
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
    return <SendingGoal goal={draft.prompt} since={sentAt} />;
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
