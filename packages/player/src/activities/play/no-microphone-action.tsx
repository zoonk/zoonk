"use client";

import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Starts or goes on with a set that isn't listened to: the app plays and the learner joins in. */
export function NoMicrophoneAction(
  props: Omit<React.ComponentProps<typeof QuestionSecondAction>, "children">,
) {
  const t = useExtracted();

  return (
    <QuestionSecondAction {...props}>
      <MicOffIcon aria-hidden="true" />
      {t("No microphone")}
    </QuestionSecondAction>
  );
}
