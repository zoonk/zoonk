"use client";

import { Suspense, lazy } from "react";
import { loadAfterSend } from "../load-after-send";
import { type DraftStepProps } from "./draft-read";
import { UnderstandingWait } from "./understanding-wait";

const ReadDraft = lazy(() => loadAfterSend().then((screens) => ({ default: screens.ReadDraft })));

export function DraftScreen({
  draft,
  draftActions,
  sentAt,
  ...props
}: DraftStepProps & { sentAt?: number }) {
  const understanding = draft.status === "understood" ? draft.understanding : null;

  if (!understanding) {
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

  return (
    <Suspense>
      <ReadDraft
        draft={draft}
        draftActions={draftActions}
        understanding={understanding}
        {...props}
      />
    </Suspense>
  );
}
