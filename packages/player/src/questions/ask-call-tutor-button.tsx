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
  const { name } = identity;

  const label = {
    call: t("Ask {name} about this call", { name }),
    speakingMock: t("Ask {name} about this speaking mock", { name }),
    task: t("Ask {name} about this task", { name }),
  }[getCallAbout(call)];

  return <AskTutorButton identity={identity} label={label} onClick={onClick} size="task" />;
}
