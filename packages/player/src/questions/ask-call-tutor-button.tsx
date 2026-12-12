"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type LearnBuddy, useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { useExtracted } from "next-intl";
import { AskTutorButton } from "./ask-tutor-button";
import { getCallAbout } from "./call-about";

export function AskCallTutorButton({
  buddy,
  call,
  onClick,
}: {
  buddy: LearnBuddy | null | undefined;
  call: LanguageConversationView;
  onClick: () => void;
}) {
  const t = useExtracted();
  const identity = useTutorIdentity(buddy);

  const about = {
    call: t("About this call"),
    speakingMock: t("About this speaking mock"),
    task: t("About this task"),
  }[getCallAbout(call)];

  return <AskTutorButton identity={identity} about={about} onClick={onClick} size="task" />;
}
