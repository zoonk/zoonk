"use client";

import { RotateCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { QuestionSecondAction } from "../../_components/question-actions";
import { WritingWait } from "../../generation/writing-wait";
import { CallStartNote } from "./call-limit-message";
import { type CallStartOutcome, useCallStart } from "./use-call-start";

/** The next try is written when a call ends, so it usually opens at once; otherwise this waits for it. */
export function TryCallAgain({
  children,
  hint,
  kind,
  onTryAgain,
}: {
  children: ReactNode;
  hint: string;
  kind: "examSpeaking" | "speakingMock";
  onTryAgain: () => Promise<CallStartOutcome>;
}) {
  const t = useExtracted();
  const call = useCallStart({ onStart: onTryAgain });

  if (call.writing) {
    return <WritingWait barHasMainAction hint={hint} kind={kind} writing={call.writing} />;
  }

  return (
    <>
      <QuestionSecondAction
        busy={call.isStarting}
        icon={<RotateCwIcon aria-hidden="true" />}
        onClick={call.start}
      >
        {children}
      </QuestionSecondAction>
      <CallStartNote call={call} failed={t("The call didn't start. Try again in a moment.")} />
    </>
  );
}
